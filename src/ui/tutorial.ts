// 튜토리얼: 미리 짜 둔 보드에서 창립 → 구매 → 확장 → 2대 주주 → 합병 → 주식 처리 → 종료 조건까지 직접 해 본다.
// 룰 엔진은 실제 게임과 똑같고, 코치(AI)의 수만 대본대로 움직인다.
import { chooseAIAction } from '../engine/ai';
import { CHAIN_BY_ID, COLS, ROW_LETTERS, TILE_COUNT } from '../engine/constants';
import { Action, GameState, actingPlayer, createGame } from '../engine/engine';

export const tileOf = (label: string) => {
  const m = label.match(/^(\d+)([A-I])$/)!;
  return ROW_LETTERS.indexOf(m[2]) * COLS + Number(m[1]) - 1;
};

const ME = 0;
const COACH = 1;

export function createTutorialState(nick: string): GameState {
  const s = createGame(
    [
      { name: nick || '나', isAI: false, difficulty: 'normal' },
      { name: '코치', isAI: true, difficulty: 'normal' },
    ],
    'classic',
    20261127,
  );
  s.cells = Array(TILE_COUNT).fill(null);
  s.cells[tileOf('2B')] = 'free';
  s.cells[tileOf('6B')] = 'nova';
  s.cells[tileOf('7B')] = 'nova';
  s.hq = { nova: tileOf('6B') };
  s.players[COACH].stocks.nova = 2;
  s.bank.nova -= 2;
  s.players[ME].hand = ['3B', '4B', '5B', '1I', '12A', '9F'].map(tileOf);
  s.players[COACH].hand = ['10G', '12E', '1A', '3H', '8I', '11C'].map(tileOf);
  const used = new Set([...s.players.flatMap((p) => p.hand), ...s.cells.map((c, i) => (c ? i : -1))]);
  s.pool = Array.from({ length: TILE_COUNT }, (_, i) => i).filter((i) => !used.has(i));
  s.current = ME;
  s.phase = 'place';
  s.turn = 1;
  s.log = [];
  s.logSeq = 0;
  s.log.push({ id: s.logSeq++, text: '튜토리얼을 시작합니다. 코치가 노바 체인(2칸)의 주식 2장을 갖고 있어요', kind: 'info' });
  return s;
}

/** 코치가 둘 수 (대본). 합병 주식 처리는 일반 AI가 판단한다. */
const COACH_SCRIPT: Action[] = [
  { type: 'place', tile: tileOf('10G') },
  { type: 'buy', purchases: { nova: 1 } },
  { type: 'place', tile: tileOf('12E') },
  { type: 'buy', purchases: {} },
];

export function tutorialAI(state: GameState, used: number): { action: Action | null; used: number } {
  if (actingPlayer(state) !== COACH) return { action: null, used };
  if (state.phase === 'dispose') return { action: chooseAIAction(state), used };
  if (used >= COACH_SCRIPT.length) return { action: null, used }; // 대본이 끝나면 코치는 멈춘다
  return { action: COACH_SCRIPT[used], used: used + 1 };
}

export interface TutorialStep {
  title: string;
  body: (s: GameState) => string;
  /** '다음' 버튼으로 넘어가는 설명 단계 */
  manual?: boolean;
  /** 이 조건이 되면 다음 단계로 */
  done?: (s: GameState) => boolean;
  /** 허용하지 않는 행동이면 안내 문구 */
  allow?: (s: GameState, a: Action) => string | null;
  /** 깜빡여 줄 손패 타일 */
  hint?: number;
  final?: boolean;
}

const onlyTile = (label: string) => (_s: GameState, a: Action) =>
  a.type === 'place' && a.tile !== tileOf(label) ? `이번에는 ${label}를 놓아 보세요` : null;

const myChainName = (s: GameState) => {
  const c = s.cells[tileOf('2B')];
  return c && c !== 'free' ? CHAIN_BY_ID[c].name : '내 체인';
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: '에스콰이어에 오신 걸 환영해요',
    body: () =>
      '게임이 끝났을 때 현금이 가장 많은 사람이 이겨요. 타일을 놓아 호텔 체인을 만들고, 커질 체인의 주식을 미리 사 두었다가 합병 때 보너스를 받는 게임이에요. 5분이면 끝나요.',
    manual: true,
  },
  {
    title: '보드와 손패',
    body: () =>
      '보드는 1A부터 12I까지 108칸이에요. 아래에 있는 6장이 내 손패이고, 보드의 금색 테두리 칸이 내 타일 자리예요. 파란 노바 체인(2칸)은 코치 것이에요.',
    manual: true,
  },
  {
    title: '1. 첫 타일 놓기',
    body: () => '손패에서 3B를 한 번 누르고, 한 번 더 누르세요. 2B 건물과 붙으면서 새 체인이 생겨요. (대각선은 이어진 걸로 치지 않아요)',
    hint: tileOf('3B'),
    allow: onlyTile('3B'),
    done: (s) => s.phase === 'found',
  },
  {
    title: '2. 체인 창립',
    body: () => '이름을 붙일 체인을 아무거나 고르세요. 저가·중가·고가에 따라 같은 크기라도 주가가 달라요. 창립한 사람은 주식 1장을 무료로 받아요.',
    done: (s) => s.phase === 'buy',
  },
  {
    title: '3. 주식 사기',
    body: (s) =>
      `한 턴에 3장까지 주식을 살 수 있어요. ${myChainName(s)} 주식을 2장 사 보세요. 체인이 클수록 주가가 높고, 1·2대 주주가 되면 합병 때 보너스를 받아요. 다 사면 ‘턴 끝내기’를 누르세요.`,
    allow: (s, a) => {
      if (a.type !== 'buy') return null;
      if (a.purchases.nova) return `이번에는 ${myChainName(s)} 주식만 사 보세요`;
      if (Object.values(a.purchases).reduce((x, y) => x + (y ?? 0), 0) === 0) return `${myChainName(s)} 주식을 1장 이상 사 보세요`;
      return null;
    },
    done: (s) => s.current === COACH,
  },
  {
    title: '코치 차례',
    body: () => '코치(AI)가 타일을 놓고 노바 주식을 1장 더 사요. 이제 코치가 노바를 3장 가진 1대 주주예요.',
    done: (s) => s.current === ME && s.phase === 'place',
  },
  {
    title: '4. 체인 키우기',
    body: (s) => `4B를 놓아 ${myChainName(s)}를 3칸으로 키워 보세요. 칸이 늘면 주가도 올라요.`,
    hint: tileOf('4B'),
    allow: onlyTile('4B'),
    done: (s) => s.phase === 'buy',
  },
  {
    title: '5. 2대 주주 노리기',
    body: () =>
      '곧 합병이 일어날 노바 주식을 2장 사 보세요. 코치가 3장으로 1대 주주이고, 내가 2장이면 2대 주주가 돼요. 흡수되는 체인의 1·2대 주주는 보너스를 받아요.',
    allow: (_s, a) => (a.type === 'buy' && (a.purchases.nova ?? 0) !== 2 ? '노바 주식을 딱 2장 사 보세요' : null),
    done: (s) => s.current === COACH,
  },
  {
    title: '코치 차례',
    body: () => '코치가 다른 곳에 타일을 놓아요. 잠시 지켜보세요.',
    done: (s) => s.current === ME && s.phase === 'place',
  },
  {
    title: '6. 합병!',
    body: (s) =>
      `5B를 놓으면 ${myChainName(s)}(3칸)와 노바(2칸)가 이어져요. 큰 체인이 작은 체인을 흡수하고, 흡수되는 노바의 주주에게 보너스가 바로 지급돼요.`,
    hint: tileOf('5B'),
    allow: onlyTile('5B'),
    done: (s) => s.phase === 'dispose',
  },
  {
    title: '7. 보너스와 주식 처리',
    body: (s) =>
      `노바 2대 주주라서 보너스 $1,500을 받았어요(1대 주주 코치는 $3,000). 이제 노바 주식 2장을 처리해요. 매도하면 돈으로, 2장을 ${myChainName(s)} 1장으로 교환할 수도, 그냥 보유할 수도 있어요. 골라서 ‘확정’을 누르세요.`,
    done: (s) => s.phase === 'buy',
  },
  {
    title: '8. 턴 마무리',
    body: () => '합병이 끝났어요. 원하면 주식을 더 사고 ‘턴 끝내기’를 누르세요.',
    done: (s) => s.current === COACH,
  },
  {
    title: '게임은 이렇게 끝나요',
    body: () =>
      '어떤 체인이 41칸 이상이 되거나 보드의 모든 체인이 11칸 이상(안전 체인)이 되면, 자기 차례에 종료를 선언할 수 있어요. 그러면 모든 체인의 보너스를 지급하고 주식을 현재 가격에 판 뒤 현금 순위를 매겨요. 11칸 이상 안전 체인은 흡수되지 않는다는 것도 기억하세요!',
    final: true,
  },
];
