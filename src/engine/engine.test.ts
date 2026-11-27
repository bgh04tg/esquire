import { describe, expect, it } from 'vitest';
import { CHAIN_IDS, COLS, STOCKS_PER_CHAIN, TILE_COUNT, stockPrice } from './constants';
import { chooseAIAction } from './ai';
import {
  GameState,
  PlayerSetup,
  actingPlayer,
  applyAction,
  canDeclareEnd,
  chainSize,
  classifyTile,
  createGame,
  payBonuses,
} from './engine';

const humans = (n: number): PlayerSetup[] =>
  Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, isAI: false, difficulty: 'normal' }));

const t = (col: number, row: number) => row * COLS + (col - 1); // 1A = t(1,0)

/** 빈 보드에서 시작하는 테스트용 상태 */
function blank(n = 3, rules: 'classic' | 'tycoon' = 'classic'): GameState {
  const s = createGame(humans(n), rules, 42);
  s.cells = Array(TILE_COUNT).fill(null);
  s.phase = 'place';
  s.current = 0;
  return s;
}

function give(s: GameState, pid: number, tile: number) {
  s.players[pid].hand = [tile, ...s.players[pid].hand.filter((x) => x !== tile)];
}

describe('주가', () => {
  it('등급과 크기에 따라 가격이 정해진다', () => {
    expect(stockPrice('sola', 2)).toBe(200);
    expect(stockPrice('nova', 5)).toBe(600);
    expect(stockPrice('crown', 8)).toBe(800);
    expect(stockPrice('onyx', 41)).toBe(1200);
    expect(stockPrice('mira', 25)).toBe(800);
  });
});

describe('게임 생성', () => {
  it('각자 6장, 보드에 순서 타일 n장', () => {
    const s = createGame(humans(4), 'classic', 7);
    expect(s.players.every((p) => p.hand.length === 6)).toBe(true);
    expect(s.cells.filter(Boolean).length).toBe(4);
    expect(s.pool.length).toBe(TILE_COUNT - 4 - 24);
    expect(s.players.every((p) => p.cash === 6000)).toBe(true);
  });
});

describe('창립과 확장', () => {
  it('인접 타일과 붙으면 창립하고 창립 보너스 1장을 받는다', () => {
    const s = blank();
    s.cells[t(1, 0)] = 'free';
    give(s, 0, t(2, 0));
    expect(classifyTile(s, t(2, 0)).kind).toBe('found');
    let s2 = applyAction(s, 0, { type: 'place', tile: t(2, 0) });
    expect(s2.phase).toBe('found');
    s2 = applyAction(s2, 0, { type: 'found', chain: 'nova' });
    expect(chainSize(s2, 'nova')).toBe(2);
    expect(s2.players[0].stocks.nova).toBe(1);
    expect(s2.bank.nova).toBe(STOCKS_PER_CHAIN - 1);
    expect(s2.phase).toBe('buy');
  });

  it('대각선은 연결로 보지 않는다', () => {
    const s = blank();
    s.cells[t(1, 0)] = 'free';
    expect(classifyTile(s, t(2, 1)).kind).toBe('single');
  });

  it('체인 옆 단독 건물은 확장 때 함께 흡수된다', () => {
    const s = blank();
    s.cells[t(1, 0)] = 'sola';
    s.cells[t(2, 0)] = 'sola';
    s.cells[t(4, 0)] = 'free';
    give(s, 0, t(3, 0));
    const s2 = applyAction(s, 0, { type: 'place', tile: t(3, 0) });
    expect(chainSize(s2, 'sola')).toBe(4);
  });

  it('7개 체인이 모두 있으면 창립 타일은 놓을 수 없다', () => {
    const s = blank();
    CHAIN_IDS.forEach((c, i) => {
      s.cells[t(1, i)] = c;
      s.cells[t(2, i)] = c;
    });
    s.cells[t(10, 8)] = 'free';
    expect(classifyTile(s, t(11, 8)).kind).toBe('blocked-nochain');
  });
});

describe('합병', () => {
  function mergeSetup(rules: 'classic' | 'tycoon' = 'classic') {
    const s = blank(3, rules);
    // 솔라 3칸: 1A 2A 3A, 노바 2칸: 5A 6A, 4A가 합병 타일
    [1, 2, 3].forEach((c) => (s.cells[t(c, 0)] = 'sola'));
    [5, 6].forEach((c) => (s.cells[t(c, 0)] = 'nova'));
    s.players[0].stocks.nova = 3;
    s.players[1].stocks.nova = 2;
    s.players[2].stocks.nova = 1;
    s.bank.nova = STOCKS_PER_CHAIN - 6;
    give(s, 0, t(4, 0));
    return s;
  }

  it('큰 체인이 살아남고 1·2대 주주 보너스가 지급된다 (Classic)', () => {
    const s = mergeSetup();
    const s2 = applyAction(s, 0, { type: 'place', tile: t(4, 0) });
    // 노바 2칸 주가 300 → 1대 3000, 2대 1500
    expect(s2.players[0].cash).toBe(6000 + 3000);
    expect(s2.players[1].cash).toBe(6000 + 1500);
    expect(s2.players[2].cash).toBe(6000);
    expect(s2.phase).toBe('dispose');
    expect(s2.merger!.disposeQueue).toEqual([0, 1, 2]);
  });

  it('매도·교환·보유 후 체인이 합쳐진다', () => {
    let s = applyAction(mergeSetup(), 0, { type: 'place', tile: t(4, 0) });
    s = applyAction(s, 0, { type: 'dispose', sell: 1, trade: 2 });
    expect(s.players[0].stocks.sola).toBe(1);
    expect(s.players[0].stocks.nova).toBe(0);
    s = applyAction(s, 1, { type: 'dispose', sell: 0, trade: 0 });
    expect(s.players[1].stocks.nova).toBe(2);
    s = applyAction(s, 2, { type: 'dispose', sell: 1, trade: 0 });
    expect(s.phase).toBe('buy');
    expect(chainSize(s, 'sola')).toBe(6);
    expect(chainSize(s, 'nova')).toBe(0);
  });

  it('교환은 2장 단위만 된다', () => {
    const s = applyAction(mergeSetup(), 0, { type: 'place', tile: t(4, 0) });
    expect(() => applyAction(s, 0, { type: 'dispose', sell: 0, trade: 1 })).toThrow();
  });

  it('크기가 같으면 생존 체인을 고른다', () => {
    const s = blank();
    [1, 2].forEach((c) => (s.cells[t(c, 0)] = 'sola'));
    [4, 5].forEach((c) => (s.cells[t(c, 0)] = 'nova'));
    give(s, 0, t(3, 0));
    let s2 = applyAction(s, 0, { type: 'place', tile: t(3, 0) });
    expect(s2.phase).toBe('survivor');
    s2 = applyAction(s2, 0, { type: 'survivor', chain: 'nova' });
    expect(chainSize(s2, 'nova')).toBe(5);
  });

  it('안전 체인 둘은 합병할 수 없다', () => {
    const s = blank();
    for (let c = 1; c <= 11; c++) {
      s.cells[t(c, 0)] = 'sola';
      s.cells[t(c, 2)] = 'nova';
    }
    expect(classifyTile(s, t(1, 1)).kind).toBe('blocked-safe');
  });

  it('Classic 동점 1대 주주는 두 보너스를 합쳐 나눈다', () => {
    const s = blank();
    s.players[0].stocks.sola = 4;
    s.players[1].stocks.sola = 4;
    s.players[2].stocks.sola = 1;
    payBonuses(s, 'sola', 2, '테스트'); // 2000 + 1000 = 3000 → 1500씩
    expect(s.players[0].cash).toBe(7500);
    expect(s.players[1].cash).toBe(7500);
    expect(s.players[2].cash).toBe(6000);
  });

  it('Tycoon은 3대 주주까지 받는다', () => {
    const s = blank(3, 'tycoon');
    s.players[0].stocks.crown = 5;
    s.players[1].stocks.crown = 3;
    s.players[2].stocks.crown = 1;
    payBonuses(s, 'crown', 5, '테스트'); // 주가 700 → 7000 / 5000 / 3500
    expect(s.players.map((p) => p.cash - 6000)).toEqual([7000, 5000, 3500]);
  });
});

describe('구매와 종료', () => {
  it('한 턴에 3장까지만 산다', () => {
    const s = blank();
    s.cells[t(1, 0)] = 'sola';
    s.cells[t(2, 0)] = 'sola';
    s.phase = 'buy';
    expect(() => applyAction(s, 0, { type: 'buy', purchases: { sola: 4 } })).toThrow();
    const s2 = applyAction(s, 0, { type: 'buy', purchases: { sola: 3 } });
    expect(s2.players[0].stocks.sola).toBe(3);
    expect(s2.players[0].cash).toBe(5400);
    expect(s2.current).toBe(1);
  });

  it('41칸 체인이 있으면 종료를 선언할 수 있다', () => {
    const s = blank();
    for (let i = 0; i < 41; i++) s.cells[i] = 'sola';
    s.players[0].stocks.sola = 2;
    s.phase = 'buy';
    expect(canDeclareEnd(s)).toBe(true);
    const s2 = applyAction(s, 0, { type: 'buy', purchases: {}, endGame: true });
    expect(s2.phase).toBe('over');
    expect(s2.results![0].player).toBe(0);
  });
});

describe('AI끼리 전체 게임 시뮬레이션', () => {
  it('300판이 모두 규칙대로 끝난다', () => {
    const levels = ['easy', 'normal', 'hard'] as const;
    for (let g = 0; g < 300; g++) {
      const n = 2 + (g % 5);
      const setups = Array.from({ length: n }, (_, i) => ({
        name: `AI${i}`,
        isAI: true,
        difficulty: levels[(g + i) % 3],
      }));
      let s = createGame(setups, g % 2 ? 'tycoon' : 'classic', g + 1);
      let steps = 0;
      let seed = g * 9973 + 1;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      while (s.phase !== 'over') {
        const pid = actingPlayer(s)!;
        s = applyAction(s, pid, chooseAIAction(s, rand));
        if (++steps > 5000) throw new Error(`게임 ${g}가 끝나지 않음`);
        // 불변 조건: 주식 총량 25장, 현금 음수 없음
        for (const c of CHAIN_IDS) {
          const total = s.bank[c] + s.players.reduce((a, p) => a + p.stocks[c], 0);
          expect(total).toBe(STOCKS_PER_CHAIN);
        }
        expect(s.players.every((p) => p.cash >= 0)).toBe(true);
      }
      expect(s.results!.length).toBe(n);
    }
  }, 120_000);
});
