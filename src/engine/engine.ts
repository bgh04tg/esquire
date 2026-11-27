// 에스콰이어 룰 엔진.
// 순수 함수로만 이루어져 있어 브라우저(미리보기·AI)와 서버(판정)에서 똑같이 쓸 수 있다.
// applyAction(state, playerId, action)은 새 상태를 돌려주고, 규칙에 어긋나면 RuleError를 던진다.

import {
  CHAINS,
  CHAIN_BY_ID,
  CHAIN_IDS,
  ChainId,
  END_SIZE,
  HAND_SIZE,
  MAX_BUY_PER_TURN,
  SAFE_SIZE,
  START_CASH,
  STOCKS_PER_CHAIN,
  TILE_COUNT,
  neighbors,
  stockPrice,
  tileCol,
  tileLabel,
  tileRow,
  won,
  josa,
} from './constants.js';

export type RuleSet = 'classic' | 'tycoon';
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface PlayerSetup {
  name: string;
  isAI: boolean;
  difficulty: Difficulty;
}

export interface Player {
  id: number;
  name: string;
  isAI: boolean;
  difficulty: Difficulty;
  cash: number;
  stocks: Record<ChainId, number>;
  hand: number[];
}

/** null = 빈 칸, 'free' = 체인에 속하지 않은 건물, ChainId = 체인 건물 */
export type Cell = null | 'free' | ChainId;

export type Phase = 'place' | 'found' | 'survivor' | 'dispose' | 'buy' | 'over';

export interface MergerState {
  tile: number;
  /** 크기가 같은 최대 체인들 (생존 체인을 고를 때) */
  candidates: ChainId[];
  survivor: ChainId | null;
  defuncts: { chain: ChainId; size: number }[];
  index: number;
  disposeQueue: number[];
}

export interface FoundState {
  tile: number;
  options: ChainId[];
}

export type LogKind = 'info' | 'place' | 'found' | 'merge' | 'bonus' | 'buy' | 'end';

export interface LogEntry {
  id: number;
  text: string;
  kind: LogKind;
  player?: number;
}

export interface BonusPayout {
  player: number;
  amount: number;
  label: string;
}

/** 화면 팝업용 이벤트 */
export type GameEvent =
  | { id: number; type: 'found'; chain: ChainId; player: number; size: number }
  | { id: number; type: 'merge'; survivor: ChainId; defuncts: { chain: ChainId; size: number }[]; player: number }
  | { id: number; type: 'bonus'; chain: ChainId; reason: string; payouts: BonusPayout[] };

export interface FinalResult {
  player: number;
  rank: number;
  startCash: number;
  bonuses: number;
  stockSales: number;
  cash: number;
}

export interface GameState {
  rules: RuleSet;
  cells: Cell[];
  pool: number[];
  players: Player[];
  bank: Record<ChainId, number>;
  hq: Partial<Record<ChainId, number>>;
  current: number;
  phase: Phase;
  found: FoundState | null;
  merger: MergerState | null;
  turn: number;
  log: LogEntry[];
  logSeq: number;
  lastPlaced: number | null;
  rng: number;
  results: FinalResult[] | null;
  /** 이번 판 이벤트 일련번호 (화면 애니메이션 트리거용) */
  version: number;
  events: GameEvent[];
  eventSeq: number;
}

export type Action =
  | { type: 'place'; tile: number }
  | { type: 'found'; chain: ChainId }
  | { type: 'survivor'; chain: ChainId }
  | { type: 'dispose'; sell: number; trade: number }
  | { type: 'buy'; purchases: Partial<Record<ChainId, number>>; endGame?: boolean };

export class RuleError extends Error {}

// ---------------------------------------------------------------- 유틸

function rand(state: GameState): number {
  // mulberry32: 시드가 같으면 같은 게임이 나오도록
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function emptyStocks(n = 0): Record<ChainId, number> {
  return Object.fromEntries(CHAIN_IDS.map((c) => [c, n])) as Record<ChainId, number>;
}

type EventInput = GameEvent extends infer E ? (E extends GameEvent ? Omit<E, 'id'> : never) : never;
function emit(state: GameState, e: EventInput) {
  if (!state.events) state.events = [];
  state.eventSeq = (state.eventSeq ?? 0) + 1;
  state.events.push({ ...e, id: state.eventSeq } as GameEvent);
  if (state.events.length > 30) state.events.splice(0, state.events.length - 30);
}

function log(state: GameState, text: string, kind: LogKind = 'info', player?: number) {
  state.log.push({ id: state.logSeq++, text, kind, player });
  if (state.log.length > 300) state.log.splice(0, state.log.length - 300);
}

const ceil100 = (n: number) => Math.ceil(n / 100) * 100;
const ceil500 = (n: number) => Math.ceil(n / 500) * 500;

export function clone(state: GameState): GameState {
  return structuredClone(state);
}

// ---------------------------------------------------------------- 조회

export function chainSizes(state: GameState): Record<ChainId, number> {
  const sizes = emptyStocks(0);
  for (const c of state.cells) if (c && c !== 'free') sizes[c]++;
  return sizes;
}

export function chainSize(state: GameState, chain: ChainId): number {
  let n = 0;
  for (const c of state.cells) if (c === chain) n++;
  return n;
}

export function activeChains(state: GameState): ChainId[] {
  const sizes = chainSizes(state);
  return CHAIN_IDS.filter((c) => sizes[c] > 0);
}

export function availableChains(state: GameState): ChainId[] {
  const sizes = chainSizes(state);
  return CHAIN_IDS.filter((c) => sizes[c] === 0);
}

export function priceOf(state: GameState, chain: ChainId): number {
  return stockPrice(chain, chainSize(state, chain));
}

export function bonusAmounts(rules: RuleSet, chain: ChainId, size: number) {
  const p = stockPrice(chain, size);
  if (rules === 'classic') return { primary: p * 10, secondary: p * 5, tertiary: 0 };
  // Tycoon 모드: 1대 10배, 2대 약 7배(500단위 올림), 3대 5배 — 실물 정보 카드로 확인 필요한 추정치
  return { primary: p * 10, secondary: ceil500(p * 7), tertiary: p * 5 };
}

export type TileKind =
  | { kind: 'single' }
  | { kind: 'grow'; chain: ChainId }
  | { kind: 'found' }
  | { kind: 'merge'; chains: ChainId[] }
  | { kind: 'blocked-safe'; chains: ChainId[] }
  | { kind: 'blocked-nochain' };

export function classifyTile(state: GameState, tile: number): TileKind {
  const adjChains = new Set<ChainId>();
  let adjFree = 0;
  for (const n of neighbors(tile)) {
    const c = state.cells[n];
    if (c === 'free') adjFree++;
    else if (c) adjChains.add(c);
  }
  const chains = [...adjChains];
  if (chains.length === 0) {
    if (adjFree === 0) return { kind: 'single' };
    if (availableChains(state).length === 0) return { kind: 'blocked-nochain' };
    return { kind: 'found' };
  }
  if (chains.length === 1) return { kind: 'grow', chain: chains[0] };
  const sizes = chainSizes(state);
  const safe = chains.filter((c) => sizes[c] >= SAFE_SIZE);
  if (safe.length >= 2) return { kind: 'blocked-safe', chains };
  return { kind: 'merge', chains };
}

export function isPlayable(state: GameState, tile: number): boolean {
  const k = classifyTile(state, tile).kind;
  return k !== 'blocked-safe' && k !== 'blocked-nochain';
}

export function playableTiles(state: GameState, playerId: number): number[] {
  return state.players[playerId].hand.filter((t) => isPlayable(state, t));
}

/** 손패 타일을 놓으면 어떻게 되는지 한 줄 설명 */
export function describeTile(state: GameState, tile: number): string {
  const k = classifyTile(state, tile);
  const sizes = chainSizes(state);
  const nm = (c: ChainId) => CHAIN_BY_ID[c].name;
  switch (k.kind) {
    case 'single':
      return '단독 건물이 됩니다';
    case 'grow':
      return `${nm(k.chain)} 확장 (${sizes[k.chain]} → ${sizes[k.chain] + 1 + countFreeGroupNear(state, tile)}칸)`;
    case 'found':
      return '새 체인을 창립합니다 (주식 1장 무료)';
    case 'merge': {
      const sorted = [...k.chains].sort((a, b) => sizes[b] - sizes[a]);
      return `합병: ${sorted.map((c) => `${nm(c)}(${sizes[c]})`).join(' ← ')}`;
    }
    case 'blocked-safe':
      return '놓을 수 없음: 안전 체인끼리는 합병할 수 없어요';
    case 'blocked-nochain':
      return '지금은 놓을 수 없음: 7개 체인이 모두 보드에 있어요';
  }
}

function countFreeGroupNear(state: GameState, tile: number): number {
  const seen = new Set<number>([tile]);
  const stack = neighbors(tile).filter((n) => state.cells[n] === 'free');
  let count = 0;
  while (stack.length) {
    const t = stack.pop()!;
    if (seen.has(t)) continue;
    seen.add(t);
    count++;
    for (const n of neighbors(t)) if (state.cells[n] === 'free' && !seen.has(n)) stack.push(n);
  }
  return count;
}

export function canDeclareEnd(state: GameState): boolean {
  const sizes = chainSizes(state);
  const active = CHAIN_IDS.filter((c) => sizes[c] > 0);
  if (active.length === 0) return false;
  return active.some((c) => sizes[c] >= END_SIZE) || active.every((c) => sizes[c] >= SAFE_SIZE);
}

export function netWorth(state: GameState, playerId: number): number {
  const p = state.players[playerId];
  const sizes = chainSizes(state);
  let v = p.cash;
  for (const c of CHAIN_IDS) if (sizes[c] > 0) v += p.stocks[c] * stockPrice(c, sizes[c]);
  return v;
}

/** 지금 행동해야 하는 플레이어 */
export function actingPlayer(state: GameState): number | null {
  if (state.phase === 'over') return null;
  if (state.phase === 'dispose') return state.merger!.disposeQueue[0];
  return state.current;
}

// ---------------------------------------------------------------- 생성

export function createGame(setups: PlayerSetup[], rules: RuleSet, seed = Date.now()): GameState {
  if (setups.length < 2 || setups.length > 6) throw new RuleError('플레이어는 2~6명이어야 해요');
  const state: GameState = {
    rules,
    cells: Array(TILE_COUNT).fill(null),
    pool: [],
    players: setups.map((s, i) => ({
      id: i,
      name: s.name,
      isAI: s.isAI,
      difficulty: s.difficulty,
      cash: START_CASH,
      stocks: emptyStocks(0),
      hand: [],
    })),
    bank: emptyStocks(STOCKS_PER_CHAIN),
    hq: {},
    current: 0,
    phase: 'place',
    found: null,
    merger: null,
    turn: 1,
    log: [],
    logSeq: 0,
    lastPlaced: null,
    rng: seed | 0,
    results: null,
    version: 0,
    events: [],
    eventSeq: 0,
  };
  // 섞기
  const pool = Array.from({ length: TILE_COUNT }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  state.pool = pool;
  log(state, `새 게임을 시작합니다 (${rules === 'classic' ? 'Classic' : 'Tycoon'} 룰, ${setups.length}명)`);
  // 순서 정하기: 각자 1장씩 놓고 1A에 가장 가까운 사람이 먼저
  let first = 0;
  let best = Infinity;
  state.players.forEach((p, i) => {
    const t = state.pool.pop()!;
    state.cells[t] = 'free';
    const score = tileCol(t) * 100 + tileRow(t);
    log(state, `${p.name}: 순서 정하기 타일 ${tileLabel(t)}`, 'place', i);
    if (score < best) {
      best = score;
      first = i;
    }
  });
  for (const p of state.players) for (let k = 0; k < HAND_SIZE; k++) p.hand.push(state.pool.pop()!);
  state.current = first;
  log(state, `${state.players[first].name}부터 시작합니다`);
  beginTurn(state);
  return state;
}

// ---------------------------------------------------------------- 진행

export function applyAction(prev: GameState, playerId: number, action: Action): GameState {
  if (prev.phase === 'over') throw new RuleError('게임이 끝났어요');
  if (actingPlayer(prev) !== playerId) throw new RuleError('지금은 내 차례가 아니에요');
  const state = clone(prev);
  state.version++;
  switch (action.type) {
    case 'place':
      doPlace(state, action.tile);
      break;
    case 'found':
      doFound(state, action.chain);
      break;
    case 'survivor':
      doSurvivor(state, action.chain);
      break;
    case 'dispose':
      doDispose(state, action.sell, action.trade);
      break;
    case 'buy':
      doBuy(state, action.purchases, !!action.endGame);
      break;
    default:
      throw new RuleError('알 수 없는 행동');
  }
  return state;
}

function floodToChain(state: GameState, from: number[], chain: ChainId) {
  const stack = [...from];
  while (stack.length) {
    const t = stack.pop()!;
    for (const n of neighbors(t)) {
      if (state.cells[n] === 'free') {
        state.cells[n] = chain;
        stack.push(n);
      }
    }
  }
}

function doPlace(state: GameState, tile: number) {
  if (state.phase !== 'place') throw new RuleError('지금은 타일을 놓을 수 없어요');
  const p = state.players[state.current];
  const idx = p.hand.indexOf(tile);
  if (idx < 0) throw new RuleError('손에 없는 타일이에요');
  const k = classifyTile(state, tile);
  if (k.kind === 'blocked-safe' || k.kind === 'blocked-nochain') throw new RuleError(describeTile(state, tile));
  p.hand.splice(idx, 1);
  state.lastPlaced = tile;
  const L = tileLabel(tile);
  switch (k.kind) {
    case 'single':
      state.cells[tile] = 'free';
      log(state, `${p.name}: ${L} 배치`, 'place', p.id);
      state.phase = 'buy';
      break;
    case 'grow': {
      state.cells[tile] = k.chain;
      floodToChain(state, [tile], k.chain);
      log(state, `${p.name}: ${L} 배치 → ${CHAIN_BY_ID[k.chain].name} ${chainSize(state, k.chain)}칸`, 'place', p.id);
      state.phase = 'buy';
      break;
    }
    case 'found':
      state.cells[tile] = 'free';
      state.found = { tile, options: availableChains(state) };
      state.phase = 'found';
      log(state, `${p.name}: ${L} 배치 → 새 체인 창립`, 'place', p.id);
      break;
    case 'merge': {
      const sizes = chainSizes(state);
      const max = Math.max(...k.chains.map((c) => sizes[c]));
      const tied = k.chains.filter((c) => sizes[c] === max);
      state.merger = { tile, candidates: tied, survivor: null, defuncts: [], index: 0, disposeQueue: [] };
      log(state, `${p.name}: ${L} 배치 → 합병 발생`, 'merge', p.id);
      if (tied.length > 1) {
        state.phase = 'survivor';
      } else {
        startMerger(state, tied[0]);
      }
      break;
    }
  }
}

function doFound(state: GameState, chain: ChainId) {
  if (state.phase !== 'found' || !state.found) throw new RuleError('지금은 체인을 고를 수 없어요');
  if (!state.found.options.includes(chain)) throw new RuleError('고를 수 없는 체인이에요');
  const { tile } = state.found;
  const p = state.players[state.current];
  state.cells[tile] = chain;
  floodToChain(state, [tile], chain);
  state.hq[chain] = tile;
  const size = chainSize(state, chain);
  const info = CHAIN_BY_ID[chain];
  if (state.bank[chain] > 0) {
    state.bank[chain]--;
    p.stocks[chain]++;
    log(state, `${p.name}: ${info.name} 창립 (${size}칸) · 창립 보너스 주식 1장`, 'found', p.id);
  } else {
    const cash = stockPrice(chain, size);
    p.cash += cash;
    log(state, `${p.name}: ${info.name} 창립 (${size}칸) · 주식이 없어 ${won(cash)} 지급`, 'found', p.id);
  }
  emit(state, { type: 'found', chain, player: p.id, size });
  state.found = null;
  state.phase = 'buy';
}

function doSurvivor(state: GameState, chain: ChainId) {
  if (state.phase !== 'survivor' || !state.merger) throw new RuleError('지금은 생존 체인을 고를 수 없어요');
  if (!state.merger.candidates.includes(chain)) throw new RuleError('고를 수 없는 체인이에요');
  startMerger(state, chain);
}

function startMerger(state: GameState, survivor: ChainId) {
  const m = state.merger!;
  const sizes = chainSizes(state);
  const adj = new Set<ChainId>();
  for (const n of neighbors(m.tile)) {
    const c = state.cells[n];
    if (c && c !== 'free') adj.add(c);
  }
  m.survivor = survivor;
  // 큰 체인부터 처리 (크기가 같으면 체인 순서대로)
  m.defuncts = [...adj]
    .filter((c) => c !== survivor)
    .sort((a, b) => sizes[b] - sizes[a] || CHAIN_IDS.indexOf(a) - CHAIN_IDS.indexOf(b))
    .map((c) => ({ chain: c, size: sizes[c] }));
  m.index = 0;
  emit(state, { type: 'merge', survivor, defuncts: m.defuncts.map((d) => ({ ...d })), player: state.current });
  log(
    state,
    `합병: ${CHAIN_BY_ID[survivor].name}(${sizes[survivor]}칸)이 ${m.defuncts
      .map((d) => `${CHAIN_BY_ID[d.chain].name}(${d.size}칸)`)
      .join(', ')} 흡수`,
    'merge',
  );
  processDefunct(state);
}

function processDefunct(state: GameState) {
  const m = state.merger!;
  while (m.index < m.defuncts.length) {
    const d = m.defuncts[m.index];
    payBonuses(state, d.chain, d.size, '합병');
    const n = state.players.length;
    m.disposeQueue = [];
    for (let k = 0; k < n; k++) {
      const pid = (state.current + k) % n;
      if (state.players[pid].stocks[d.chain] > 0) m.disposeQueue.push(pid);
    }
    if (m.disposeQueue.length > 0) {
      state.phase = 'dispose';
      return;
    }
    m.index++;
  }
  finishMerger(state);
}

function finishMerger(state: GameState) {
  const m = state.merger!;
  const survivor = m.survivor!;
  const defunct = new Set(m.defuncts.map((d) => d.chain));
  for (let i = 0; i < state.cells.length; i++) {
    const c = state.cells[i];
    if (c && c !== 'free' && defunct.has(c)) state.cells[i] = survivor;
  }
  state.cells[m.tile] = survivor;
  const all: number[] = [];
  state.cells.forEach((c, i) => c === survivor && all.push(i));
  floodToChain(state, all, survivor);
  for (const d of defunct) delete state.hq[d];
  log(state, `${josa(CHAIN_BY_ID[survivor].name, '이가')} ${chainSize(state, survivor)}칸이 되었습니다`, 'merge');
  state.merger = null;
  state.phase = 'buy';
}

function doDispose(state: GameState, sell: number, trade: number) {
  if (state.phase !== 'dispose' || !state.merger) throw new RuleError('지금은 주식을 처리할 수 없어요');
  const m = state.merger;
  const pid = m.disposeQueue[0];
  const p = state.players[pid];
  const d = m.defuncts[m.index];
  const survivor = m.survivor!;
  const have = p.stocks[d.chain];
  if (!Number.isInteger(sell) || !Number.isInteger(trade) || sell < 0 || trade < 0)
    throw new RuleError('수량이 올바르지 않아요');
  if (trade % 2 !== 0) throw new RuleError('교환은 2장 단위로만 할 수 있어요');
  if (sell + trade > have) throw new RuleError('가진 주식보다 많아요');
  if (trade / 2 > state.bank[survivor]) throw new RuleError(`${CHAIN_BY_ID[survivor].name} 주식이 은행에 부족해요`);
  const price = stockPrice(d.chain, d.size);
  p.stocks[d.chain] -= sell + trade;
  state.bank[d.chain] += sell + trade;
  p.cash += sell * price;
  p.stocks[survivor] += trade / 2;
  state.bank[survivor] -= trade / 2;
  const hold = have - sell - trade;
  const parts = [];
  if (sell) parts.push(`매도 ${sell}장(${won(sell * price)})`);
  if (trade) parts.push(`교환 ${trade}장 → ${CHAIN_BY_ID[survivor].name} ${trade / 2}장`);
  if (hold) parts.push(`보유 ${hold}장`);
  log(state, `${p.name}: ${CHAIN_BY_ID[d.chain].name} 주식 ${parts.join(', ')}`, 'merge', pid);
  m.disposeQueue.shift();
  if (m.disposeQueue.length === 0) {
    m.index++;
    processDefunct(state);
    }
}

export function payBonuses(state: GameState, chain: ChainId, size: number, reason: string): BonusPayout[] {
  const { primary, secondary, tertiary } = bonusAmounts(state.rules, chain, size);
  const holders = state.players.filter((p) => p.stocks[chain] > 0);
  const payouts: BonusPayout[] = [];
  if (holders.length === 0) return payouts;
  // 보유량이 같은 사람끼리 묶기
  const groups: number[][] = [];
  [...holders]
    .sort((a, b) => b.stocks[chain] - a.stocks[chain])
    .forEach((p) => {
      const g = groups[groups.length - 1];
      if (g && state.players[g[0]].stocks[chain] === p.stocks[chain]) g.push(p.id);
      else groups.push([p.id]);
    });
  const give = (ids: number[], total: number, label: string) => {
    if (!ids || ids.length === 0 || total <= 0) return;
    const each = ceil100(total / ids.length);
    for (const id of ids) payouts.push({ player: id, amount: each, label: ids.length > 1 ? `${label} 공동` : label });
  };
  const [g1, g2, g3] = groups;
  if (state.rules === 'classic') {
    if (holders.length === 1) give(g1, primary + secondary, '단독 주주');
    else if (g1.length > 1) give(g1, primary + secondary, '1대 주주');
    else {
      give(g1, primary, '1대 주주');
      give(g2, secondary, '2대 주주');
    }
  } else {
    if (holders.length === 1) give(g1, primary + tertiary, '단독 주주');
    else if (g1.length > 1) {
      give(g1, primary + secondary, '1대 주주');
      if (g2) give(g2, tertiary, '3대 주주');
    } else {
      give(g1, primary, '1대 주주');
      if (g2 && g2.length > 1) give(g2, secondary + tertiary, '2대 주주');
      else {
        give(g2, secondary, '2대 주주');
        if (g3) give(g3, tertiary, '3대 주주');
      }
    }
  }
  for (const po of payouts) state.players[po.player].cash += po.amount;
  if (payouts.length && reason !== '최종') emit(state, { type: 'bonus', chain, reason, payouts });
  if (payouts.length) {
    log(
      state,
      `${reason} 보너스 · ${CHAIN_BY_ID[chain].name}: ${payouts
        .map((po) => `${state.players[po.player].name} ${won(po.amount)}(${po.label})`)
        .join(', ')}`,
      'bonus',
    );
  }
  return payouts;
}

function doBuy(state: GameState, purchases: Partial<Record<ChainId, number>>, endGame: boolean) {
  if (state.phase !== 'buy') throw new RuleError('지금은 주식을 살 수 없어요');
  const p = state.players[state.current];
  const sizes = chainSizes(state);
  let total = 0;
  let cost = 0;
  const bought: string[] = [];
  for (const c of CHAIN_IDS) {
    const n = purchases[c] ?? 0;
    if (!n) continue;
    if (!Number.isInteger(n) || n < 0) throw new RuleError('수량이 올바르지 않아요');
    if (sizes[c] === 0) throw new RuleError(`${josa(CHAIN_BY_ID[c].name, '은는')} 보드에 없어요`);
    if (n > state.bank[c]) throw new RuleError(`${CHAIN_BY_ID[c].name} 주식이 부족해요`);
    total += n;
    cost += n * stockPrice(c, sizes[c]);
    bought.push(`${CHAIN_BY_ID[c].name} ${n}장`);
  }
  if (total > MAX_BUY_PER_TURN) throw new RuleError(`한 턴에 최대 ${MAX_BUY_PER_TURN}장까지 살 수 있어요`);
  if (cost > p.cash) throw new RuleError('현금이 부족해요');
  if (endGame && !canDeclareEnd(state)) throw new RuleError('아직 종료 조건이 아니에요');
  for (const c of CHAIN_IDS) {
    const n = purchases[c] ?? 0;
    if (!n) continue;
    state.bank[c] -= n;
    p.stocks[c] += n;
  }
  p.cash -= cost;
  if (total) log(state, `${p.name}: ${bought.join(', ')} 구매 (${won(cost)})`, 'buy', p.id);
  if (endGame) {
    log(state, `${p.name}: 게임 종료를 선언했습니다`, 'end', p.id);
    finishGame(state);
    return;
  }
  endTurn(state);
}

function endTurn(state: GameState) {
  const p = state.players[state.current];
  // 영구히 놓을 수 없는 타일(안전 체인 둘을 잇는 타일)은 버리고 새로 뽑는다
  const dead = p.hand.filter((t) => classifyTile(state, t).kind === 'blocked-safe');
  if (dead.length) {
    p.hand = p.hand.filter((t) => !dead.includes(t));
    log(state, `${p.name}: 놓을 수 없는 타일 ${josa(dead.map(tileLabel).join(', '), '을를')} 버렸습니다`, 'info', p.id);
  }
  while (p.hand.length < HAND_SIZE && state.pool.length) p.hand.push(state.pool.pop()!);
  state.current = (state.current + 1) % state.players.length;
  state.turn++;
  state.lastPlaced = null;
  beginTurn(state);
}

function beginTurn(state: GameState) {
  state.phase = 'place';
  // 아무도 놓을 수 없고 더미도 비었으면 자동 종료
  // (안전 체인 사이에 낀 타일을 가진 사람이 있으면 버리고 새로 뽑을 수 있으니 아직 기다린다)
  const anyone = state.players.some((pl) => pl.hand.some((t) => isPlayable(state, t)));
  const canRefresh =
    state.pool.length > 0 && state.players.some((pl) => pl.hand.some((t) => classifyTile(state, t).kind === 'blocked-safe'));
  if (!anyone && !canRefresh) {
    log(state, '더 이상 놓을 수 있는 타일이 없어 게임이 끝납니다', 'end');
    finishGame(state);
    return;
  }
  const p = state.players[state.current];
  if (!p.hand.some((t) => isPlayable(state, t))) {
    log(state, `${p.name}: 놓을 수 있는 타일이 없어 배치를 건너뜁니다`, 'info', p.id);
    state.phase = 'buy';
  }
}

function finishGame(state: GameState) {
  const start = state.players.map((p) => p.cash);
  const bonus = state.players.map(() => 0);
  const sales = state.players.map(() => 0);
  const sizes = chainSizes(state);
  for (const c of CHAIN_IDS) {
    if (sizes[c] === 0) continue;
    for (const po of payBonuses(state, c, sizes[c], '최종')) bonus[po.player] += po.amount;
  }
  for (const p of state.players) {
    for (const c of CHAIN_IDS) {
      const n = p.stocks[c];
      if (!n) continue;
      if (sizes[c] > 0) {
        const v = n * stockPrice(c, sizes[c]);
        p.cash += v;
        sales[p.id] += v;
      }
      state.bank[c] += n;
      p.stocks[c] = 0;
    }
  }
  const order = [...state.players].sort((a, b) => b.cash - a.cash);
  state.results = order.map((p) => ({
    player: p.id,
    rank: order.findIndex((q) => q.cash === p.cash) + 1,
    startCash: start[p.id],
    bonuses: bonus[p.id],
    stockSales: sales[p.id],
    cash: p.cash,
  }));
  state.phase = 'over';
  state.found = null;
  state.merger = null;
  const winners = state.results.filter((r) => r.rank === 1).map((r) => state.players[r.player].name);
  log(state, `게임 종료! 우승: ${winners.join(', ')} (${won(state.results[0].cash)})`, 'end');
}

export const ALL_CHAINS = CHAINS;
