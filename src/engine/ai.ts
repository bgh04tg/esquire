// AI 플레이어. 사람과 같은 정보(자기 손패 + 공개 정보)만 보고 판단한다.
// easy: 무작위에 가까움 / normal: 규칙 기반 / hard: 한 수 앞을 계산해 최종 자산 기대값이 큰 쪽

import { CHAIN_BY_ID, CHAIN_IDS, ChainId, MAX_BUY_PER_TURN, SAFE_SIZE, stockPrice } from './constants';
import {
  Action,
  GameState,
  applyAction,
  actingPlayer,
  bonusAmounts,
  canDeclareEnd,
  chainSizes,
  netWorth,
  playableTiles,
} from './engine';

type Rand = () => number;

const pick = <T,>(arr: T[], r: Rand) => arr[Math.floor(r() * arr.length)];

export function chooseAIAction(state: GameState, rand: Rand = Math.random): Action {
  const pid = actingPlayer(state);
  if (pid === null) throw new Error('행동할 플레이어가 없음');
  const me = state.players[pid];
  const level = me.difficulty;
  switch (state.phase) {
    case 'place': {
      const tiles = playableTiles(state, pid);
      if (level === 'easy') return { type: 'place', tile: pick(tiles, rand) };
      let best = tiles[0];
      let bestScore = -Infinity;
      for (const t of tiles) {
        const s = scorePlacement(state, pid, t);
        const noise = level === 'normal' ? rand() * 400 : rand() * 50;
        if (s + noise > bestScore) {
          bestScore = s + noise;
          best = t;
        }
      }
      return { type: 'place', tile: best };
    }
    case 'found':
      return { type: 'found', chain: chooseFoundChain(state, pid, rand) };
    case 'survivor': {
      const cands = state.merger!.candidates;
      if (level === 'easy') return { type: 'survivor', chain: pick(cands, rand) };
      // 내가 많이 가진 체인을 살린다
      const best = [...cands].sort((a, b) => me.stocks[b] - me.stocks[a])[0];
      return { type: 'survivor', chain: best };
    }
    case 'dispose':
      return chooseDispose(state, pid);
    case 'buy':
      return chooseBuy(state, pid, rand);
    default:
      throw new Error('AI가 행동할 수 없는 단계');
  }
}

function chooseFoundChain(state: GameState, pid: number, rand: Rand): ChainId {
  const opts = state.found!.options;
  const me = state.players[pid];
  if (me.difficulty === 'easy') return pick(opts, rand);
  // 예전에 들고 있던 주식이 있으면 그 체인을 되살린다, 아니면 비싼 체인
  const held = opts.filter((c) => me.stocks[c] > 0).sort((a, b) => me.stocks[b] - me.stocks[a]);
  if (held.length) return held[0];
  return [...opts].sort((a, b) => CHAIN_BY_ID[b].tier - CHAIN_BY_ID[a].tier)[0];
}

function chooseDispose(state: GameState, pid: number): Action {
  const m = state.merger!;
  const me = state.players[pid];
  const d = m.defuncts[m.index];
  const have = me.stocks[d.chain];
  const survivor = m.survivor!;
  if (me.difficulty === 'easy') return { type: 'dispose', sell: have, trade: 0 };
  const sizes = chainSizes(state);
  const futureSize = sizes[survivor] + m.defuncts.reduce((s, x) => s + x.size, 0) + 1;
  const sellPrice = stockPrice(d.chain, d.size);
  const survPrice = stockPrice(survivor, futureSize);
  // 2장을 1장으로 바꾸는 게 파는 것보다 이득이면 교환
  let trade = 0;
  if (survPrice > sellPrice * 2 * (me.difficulty === 'hard' ? 0.9 : 1.1) || (futureSize >= SAFE_SIZE && me.difficulty === 'hard')) {
    trade = Math.min(Math.floor(have / 2) * 2, state.bank[survivor] * 2);
  }
  return { type: 'dispose', sell: have - trade, trade };
}

/** 이 타일을 놓았을 때 나의 기대 자산 */
function scorePlacement(state: GameState, pid: number, tile: number): number {
  let s: GameState;
  try {
    s = applyAction(state, pid, { type: 'place', tile });
    // 창립·합병 선택은 간단한 규칙으로 끝까지 진행해 본다
    let guard = 0;
    while ((s.phase === 'found' || s.phase === 'survivor' || s.phase === 'dispose') && guard++ < 40) {
      const actor = actingPlayer(s)!;
      let a: Action;
      if (s.phase === 'found') a = { type: 'found', chain: chooseFoundChain(s, actor, () => 0.5) };
      else if (s.phase === 'survivor') {
        const me = s.players[actor];
        a = { type: 'survivor', chain: [...s.merger!.candidates].sort((x, y) => me.stocks[y] - me.stocks[x])[0] };
      } else a = { type: 'dispose', sell: s.players[actor].stocks[s.merger!.defuncts[s.merger!.index].chain], trade: 0 };
      s = applyAction(s, actor, a);
    }
  } catch {
    return -Infinity;
  }
  return evaluate(s, pid, state.players[pid].difficulty === 'hard' ? 0.6 : 0.35);
}

/** 현금 + 주식 가치 + (지금 합병되면 받을 보너스 × 가중치) − 상대 견제 */
export function evaluate(state: GameState, pid: number, bonusWeight: number): number {
  const sizes = chainSizes(state);
  let v = netWorth(state, pid);
  let best = 0;
  for (const c of CHAIN_IDS) {
    if (sizes[c] === 0) continue;
    const { primary, secondary } = bonusAmounts(state.rules, c, sizes[c]);
    const counts = state.players.map((p) => p.stocks[c]);
    const mine = counts[pid];
    if (mine === 0) continue;
    const higher = counts.filter((n, i) => i !== pid && n > mine).length;
    const equal = counts.filter((n, i) => i !== pid && n === mine).length;
    const safeFactor = sizes[c] >= SAFE_SIZE ? 0.5 : 1;
    if (higher === 0) v += ((equal ? (primary + secondary) / (equal + 1) : primary) * bonusWeight * safeFactor);
    else if (higher === 1) v += secondary * bonusWeight * 0.7 * safeFactor;
  }
  if (state.players[pid].difficulty === 'hard') {
    for (let i = 0; i < state.players.length; i++) if (i !== pid) best = Math.max(best, netWorth(state, i));
    v -= best * 0.15;
  }
  return v;
}

function chooseBuy(state: GameState, pid: number, rand: Rand): Action {
  const me = state.players[pid];
  const sizes = chainSizes(state);
  const level = me.difficulty;
  // 종료 선언: 내가 1등이면 (쉬움은 반반)
  if (canDeclareEnd(state)) {
    const myFinal = finalEstimate(state, pid);
    const leading = state.players.every((p) => p.id === pid || finalEstimate(state, p.id) <= myFinal);
    if ((level === 'easy' && rand() < 0.5) || (level !== 'easy' && leading)) {
      return { type: 'buy', purchases: {}, endGame: true };
    }
  }
  const active = CHAIN_IDS.filter((c) => sizes[c] > 0);
  const purchases: Partial<Record<ChainId, number>> = {};
  let cash = me.cash;
  const reserve = level === 'easy' ? 0 : level === 'normal' ? 800 : 1500;
  const bank = { ...state.bank };
  const mine = { ...me.stocks };
  for (let k = 0; k < MAX_BUY_PER_TURN; k++) {
    const affordable = active.filter((c) => bank[c] > 0 && stockPrice(c, sizes[c]) <= cash - (k === 0 ? 0 : reserve));
    if (!affordable.length) break;
    let choice: ChainId | null = null;
    if (level === 'easy') {
      if (rand() < 0.25) break;
      choice = pick(affordable.sort((a, b) => stockPrice(a, sizes[a]) - stockPrice(b, sizes[b])).slice(0, 3), rand);
    } else {
      let bestScore = 1.5;
      for (const c of affordable) {
        const others = Math.max(0, ...state.players.filter((p) => p.id !== pid).map((p) => p.stocks[c]));
        const lead = mine[c] - others;
        const left = MAX_BUY_PER_TURN - k;
        let score = 1;
        if (lead <= 0 && -lead < left) score = 10; // 이번 턴에 1대 주주가 될 수 있음
        else if (lead > 0 && lead <= 2) score = 6; // 1대 주주 지키기
        else if (mine[c] === 0 && others === 0) score = 5;
        else if (lead < 0) score = 3; // 2대 주주 노리기
        if (sizes[c] < SAFE_SIZE) score += 2; // 합병될 가능성
        if (level === 'hard') {
          score += CHAIN_BY_ID[c].tier * 0.5;
          if (mine[c] >= 13) score -= 6; // 과반이면 더 살 필요 없음
          if (sizes[c] >= SAFE_SIZE && lead > 3) score -= 3;
        }
        score += rand() * 0.5;
        if (score > bestScore) {
          bestScore = score;
          choice = c;
        }
      }
    }
    if (!choice) break;
    purchases[choice] = (purchases[choice] ?? 0) + 1;
    bank[choice]--;
    mine[choice]++;
    cash -= stockPrice(choice, sizes[choice]);
  }
  return { type: 'buy', purchases };
}

/** 지금 끝나면 받을 최종 금액 추정 */
function finalEstimate(state: GameState, pid: number): number {
  const sizes = chainSizes(state);
  let v = netWorth(state, pid);
  for (const c of CHAIN_IDS) {
    if (sizes[c] === 0) continue;
    const counts = state.players.map((p) => p.stocks[c]);
    const mine = counts[pid];
    if (!mine) continue;
    const { primary, secondary } = bonusAmounts(state.rules, c, sizes[c]);
    const higher = counts.filter((n, i) => i !== pid && n > mine).length;
    if (higher === 0) v += primary;
    else if (higher === 1) v += secondary;
  }
  return v;
}
