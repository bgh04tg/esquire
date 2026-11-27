// 보드·체인·주가 같은 고정 데이터.
// 공개 서비스용이라 원작(Acquire)의 호텔 이름 대신 자체 체인 이름을 쓴다.

export const COLS = 12;
export const ROWS = 9;
export const TILE_COUNT = COLS * ROWS; // 108
export const ROW_LETTERS = 'ABCDEFGHI';
export const HAND_SIZE = 6;
export const STOCKS_PER_CHAIN = 25;
export const START_CASH = 6000;
export const MAX_BUY_PER_TURN = 3;
export const SAFE_SIZE = 11;
export const END_SIZE = 41;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export type ChainId = 'sola' | 'mira' | 'nova' | 'aurora' | 'vega' | 'crown' | 'onyx';

export interface ChainInfo {
  id: ChainId;
  name: string;
  initial: string;
  /** 0 = 저가, 1 = 중가, 2 = 고가 */
  tier: 0 | 1 | 2;
  color: string;
}

export const CHAINS: ChainInfo[] = [
  { id: 'sola', name: '솔라', initial: 'S', tier: 0, color: '#f59e0b' },
  { id: 'mira', name: '미라', initial: 'M', tier: 0, color: '#ef4444' },
  { id: 'nova', name: '노바', initial: 'N', tier: 1, color: '#3b82f6' },
  { id: 'aurora', name: '오로라', initial: 'A', tier: 1, color: '#10b981' },
  { id: 'vega', name: '베가', initial: 'V', tier: 1, color: '#8b5cf6' },
  { id: 'crown', name: '크라운', initial: 'C', tier: 2, color: '#ec4899' },
  { id: 'onyx', name: '오닉스', initial: 'O', tier: 2, color: '#06b6d4' },
];

export const CHAIN_IDS = CHAINS.map((c) => c.id);
export const CHAIN_BY_ID = Object.fromEntries(CHAINS.map((c) => [c.id, c])) as Record<ChainId, ChainInfo>;
export const TIER_LABEL = ['저가', '중가', '고가'] as const;

/** 체인 크기별 1주 가격 (저가 기준). 중가는 +100, 고가는 +200. */
export function basePrice(size: number): number {
  if (size < 2) return 0;
  if (size <= 5) return size * 100;
  if (size <= 10) return 600;
  if (size <= 20) return 700;
  if (size <= 30) return 800;
  if (size <= 40) return 900;
  return 1000;
}

export function stockPrice(chain: ChainId, size: number): number {
  if (size < 2) return 0;
  return basePrice(size) + CHAIN_BY_ID[chain].tier * 100;
}

/** 주가표 표시용 구간 */
export const PRICE_BRACKETS: { label: string; size: number }[] = [
  { label: '2', size: 2 },
  { label: '3', size: 3 },
  { label: '4', size: 4 },
  { label: '5', size: 5 },
  { label: '6~10', size: 6 },
  { label: '11~20', size: 11 },
  { label: '21~30', size: 21 },
  { label: '31~40', size: 31 },
  { label: '41+', size: 41 },
];

export function tileLabel(tile: number): string {
  const col = tile % COLS;
  const row = Math.floor(tile / COLS);
  return `${col + 1}${ROW_LETTERS[row]}`;
}

export function tileCol(tile: number) {
  return tile % COLS;
}
export function tileRow(tile: number) {
  return Math.floor(tile / COLS);
}

export function neighbors(tile: number): number[] {
  const col = tile % COLS;
  const row = Math.floor(tile / COLS);
  const out: number[] = [];
  if (col > 0) out.push(tile - 1);
  if (col < COLS - 1) out.push(tile + 1);
  if (row > 0) out.push(tile - COLS);
  if (row < ROWS - 1) out.push(tile + COLS);
  return out;
}

export function won(n: number): string {
  return `$${n.toLocaleString('en-US')}`;
}

/** 한국어 조사: 받침 여부에 따라 '이/가', '을/를', '은/는', '와/과' 고르기 */
export function josa(word: string, pair: '이가' | '을를' | '은는' | '와과'): string {
  const last = word.charCodeAt(word.length - 1);
  const isHangul = last >= 0xac00 && last <= 0xd7a3;
  const hasFinal = isHangul ? (last - 0xac00) % 28 !== 0 : false;
  return word + (hasFinal ? pair[0] : pair[1]);
}
