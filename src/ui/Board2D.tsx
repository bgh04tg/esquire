// 2D 평면 보드 (3D를 못 쓰는 기기·가려진 칸 확인용)
import { CHAIN_BY_ID, COLS, ChainId, SAFE_SIZE, TILE_COUNT, tileLabel } from '../engine/constants';
import { GameState, chainSizes, isPlayable } from '../engine/engine';

export default function Board2D({
  state,
  hand,
  selected,
  onCellClick,
  onChainClick,
}: {
  state: GameState;
  hand: number[];
  selected: number | null;
  onCellClick: (t: number) => void;
  onChainClick: (c: ChainId) => void;
}) {
  const sizes = chainSizes(state);
  const handSet = new Set(hand);
  const pending = state.merger?.tile ?? state.found?.tile ?? null;
  return (
    <div className="flex h-full w-full items-center justify-center p-2 sm:p-4" style={{ containerType: 'size' }}>
      <div
        className="grid gap-[2px] rounded-xl bg-ink-800 p-[3px] sm:gap-1 sm:p-1.5"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, width: 'min(100cqw, 100cqh * 1.3)' }}
        role="grid"
        aria-label="게임 보드"
      >
        {Array.from({ length: TILE_COUNT }, (_, t) => {
          const cell = state.cells[t];
          const inHand = handSet.has(t) && !cell;
          const isSel = selected === t;
          const chain = cell && cell !== 'free' ? CHAIN_BY_ID[cell] : null;
          const hq = chain && state.hq[chain.id] === t;
          const safe = chain && sizes[chain.id] >= SAFE_SIZE;
          let cls = 'bg-ink-900 text-slate-600';
          let style: React.CSSProperties | undefined;
          if (cell === 'free') cls = 'bg-slate-500 text-white';
          else if (chain) {
            cls = 'text-white font-bold';
            style = { background: chain.color, boxShadow: safe ? `0 0 0 2px #fff6 inset` : undefined };
          } else if (pending === t) cls = 'bg-gold-300 text-ink-950 animate-pulse';
          else if (inHand) cls = isPlayable(state, t) ? 'bg-gold-500/20 text-gold-300 ring-1 ring-gold-400' : 'bg-ink-800 text-slate-500 ring-1 ring-slate-600';
          return (
            <button
              key={t}
              role="gridcell"
              aria-label={`${tileLabel(t)}${chain ? ` ${chain.name}` : cell === 'free' ? ' 단독 건물' : ''}`}
              onClick={() => (chain ? onChainClick(chain.id) : onCellClick(t))}
              className={`relative flex aspect-square items-center justify-center rounded-[3px] text-[9px] leading-none sm:rounded-md sm:text-[11px] ${cls} ${isSel ? 'outline-2 outline-offset-1 outline-gold-300' : ''} ${state.lastPlaced === t ? 'ring-2 ring-gold-300' : ''}`}
              style={style}
            >
              {chain ? (hq ? `★${chain.initial}` : chain.initial) : tileLabel(t)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
