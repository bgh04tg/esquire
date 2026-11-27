// 창립·합병·안전 체인·종료 가능 같은 큰 사건을 팝업으로 알려 준다
import { useCallback, useEffect, useRef, useState } from 'react';
import { josa, CHAIN_BY_ID, CHAIN_IDS, ChainId, SAFE_SIZE, won } from '../engine/constants';
import { BonusPayout, GameState, canDeclareEnd, chainSizes } from '../engine/engine';

export type Popup =
  | { key: string; kind: 'found'; chain: ChainId; player: number; size: number }
  | {
      key: string;
      kind: 'merge';
      survivor: ChainId;
      defuncts: { chain: ChainId; size: number }[];
      player: number;
      bonuses: { chain: ChainId; payouts: BonusPayout[] }[];
    }
  | { key: string; kind: 'safe'; chain: ChainId; size: number }
  | { key: string; kind: 'endable' };

const DURATION: Record<Popup['kind'], number> = { found: 2400, merge: 4200, safe: 2600, endable: 3000 };

export function useEventPopups(state: GameState) {
  const lastSeen = useRef(state.eventSeq ?? 0);
  const prevSizes = useRef(chainSizes(state));
  const prevEnd = useRef(canDeclareEnd(state));
  const [queue, setQueue] = useState<Popup[]>([]);

  useEffect(() => {
    const fresh = (state.events ?? []).filter((e) => e.id > lastSeen.current);
    lastSeen.current = state.eventSeq ?? lastSeen.current;
    const out: Popup[] = [];
    for (const e of fresh) {
      if (e.type === 'found') out.push({ key: `f${e.id}`, kind: 'found', chain: e.chain, player: e.player, size: e.size });
      else if (e.type === 'merge')
        out.push({ key: `m${e.id}`, kind: 'merge', survivor: e.survivor, defuncts: e.defuncts, player: e.player, bonuses: [] });
      else if (e.type === 'bonus') {
        // 합병 보너스는 같은 합병 팝업에 붙인다 (아직 안 보여 준 팝업이 큐에 있으면 거기에)
        const target = [...out].reverse().find((p) => p.kind === 'merge');
        if (target && target.kind === 'merge') target.bonuses.push({ chain: e.chain, payouts: e.payouts });
        else
          setQueue((q) =>
            q.map((p) => (p.kind === 'merge' && p.defuncts.some((d) => d.chain === e.chain) ? { ...p, bonuses: [...p.bonuses, { chain: e.chain, payouts: e.payouts }] } : p)),
          );
      }
    }
    // 안전 체인이 된 순간
    const sizes = chainSizes(state);
    for (const c of CHAIN_IDS) {
      if (prevSizes.current[c] < SAFE_SIZE && sizes[c] >= SAFE_SIZE) out.push({ key: `s${c}${state.version}`, kind: 'safe', chain: c, size: sizes[c] });
    }
    prevSizes.current = sizes;
    const endNow = state.phase !== 'over' && canDeclareEnd(state);
    if (endNow && !prevEnd.current) out.push({ key: `e${state.version}`, kind: 'endable' });
    prevEnd.current = endNow;
    if (out.length) setQueue((q) => [...q, ...out]);
  }, [state]);

  const current = queue[0] ?? null;
  const dismiss = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => {
    if (!current) return;
    const id = window.setTimeout(dismiss, DURATION[current.kind]);
    return () => window.clearTimeout(id);
  }, [current, dismiss]);

  return { popup: current, dismiss };
}

export function EventPopup({
  popup,
  state,
  viewer,
  animate,
  onClose,
}: {
  popup: Popup | null;
  state: GameState;
  viewer: number;
  animate: boolean;
  onClose: () => void;
}) {
  if (!popup) return null;
  const a = (cls: string) => (animate ? cls : '');
  const name = (id: number) => state.players[id]?.name ?? '';
  let accent = '#eac66b';
  let body: React.ReactNode = null;

  if (popup.kind === 'found') {
    const c = CHAIN_BY_ID[popup.chain];
    accent = c.color;
    body = (
      <div className="flex items-center gap-4">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
          {animate && <span className="ev-burst absolute inset-0 rounded-2xl" style={{ boxShadow: `0 0 0 3px ${c.color}` }} />}
          <span className={`flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-bold text-white ${a('ev-spin-in')}`} style={{ background: c.color }}>
            {c.initial}
          </span>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide" style={{ color: c.color }}>
            새 체인 창립
          </p>
          <p className="text-lg font-bold text-white">{c.name} 탄생!</p>
          <p className="text-sm text-slate-400">
            {name(popup.player)}님이 {popup.size}칸으로 창립 · 창립 보너스 주식 1장
          </p>
        </div>
      </div>
    );
  } else if (popup.kind === 'merge') {
    const s = CHAIN_BY_ID[popup.survivor];
    accent = s.color;
    body = (
      <div>
        <p className="text-xs font-semibold tracking-wide text-rose-300">합병 발생</p>
        <p className="text-lg font-bold text-white">
          {josa(s.name, '이가')} {josa(popup.defuncts.map((d) => CHAIN_BY_ID[d.chain].name).join(', '), '을를')} 흡수했어요
        </p>
        <div className="mt-3 flex items-center gap-4">
          <span
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-bold text-white ${a('ev-pulse')}`}
            style={{ background: s.color }}
          >
            {s.initial}
          </span>
          <span className={`text-xl text-slate-500 ${a('ev-fade-late')}`}>←</span>
          {popup.defuncts.map((d, i) => (
            <span
              key={d.chain}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white ${a('ev-absorb')}`}
              style={{ background: CHAIN_BY_ID[d.chain].color, ['--dx' as string]: `${-(96 + i * 60)}px`, animationDelay: `${0.5 + i * 0.15}s` }}
              title={`${CHAIN_BY_ID[d.chain].name} ${d.size}칸`}
            >
              {CHAIN_BY_ID[d.chain].initial}
            </span>
          ))}
          <span className="text-xs text-slate-400">
            {popup.defuncts.map((d) => `${CHAIN_BY_ID[d.chain].name} ${d.size}칸`).join(' · ')}
          </span>
        </div>
        {popup.bonuses.length > 0 && (
          <ul className="mt-3 space-y-1">
            {popup.bonuses.flatMap((b, bi) =>
              b.payouts.map((po, i) => {
                const mine = po.player === viewer && !state.players[po.player].isAI;
                return (
                  <li
                    key={`${b.chain}${po.player}`}
                    className={`relative flex items-center justify-between rounded-lg px-3 py-1.5 text-sm ${mine ? 'bg-gold-500/20 text-gold-300' : 'bg-ink-800 text-slate-300'} ${a('ev-rise')}`}
                    style={{ animationDelay: `${1 + (bi * 3 + i) * 0.18}s` }}
                  >
                    <span>
                      {name(po.player)}
                      {mine && ' (나)'} <span className="text-xs text-slate-500">· {CHAIN_BY_ID[b.chain].name} {po.label}</span>
                    </span>
                    <b className="tabular-nums">+{won(po.amount)}</b>
                    {mine && animate && (
                      <span className="ev-coin pointer-events-none absolute -top-1 right-3 text-base" style={{ animationDelay: `${1.3 + i * 0.18}s` }} aria-hidden>
                        ●
                      </span>
                    )}
                  </li>
                );
              }),
            )}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">흡수된 체인의 주주는 차례대로 주식을 매도·교환·보유해요</p>
      </div>
    );
  } else if (popup.kind === 'safe') {
    const c = CHAIN_BY_ID[popup.chain];
    accent = '#34d399';
    body = (
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-bold text-white" style={{ background: c.color }}>
            {c.initial}
          </span>
          <span className={`absolute -bottom-2 -right-3 rounded-md bg-emerald-400 px-1.5 py-0.5 text-[11px] font-bold text-ink-950 ${a('ev-stamp')}`}>안전</span>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-emerald-300">안전 체인</p>
          <p className="text-lg font-bold text-white">{josa(c.name, '이가')} {popup.size}칸이 됐어요</p>
          <p className="text-sm text-slate-400">11칸 이상이라 이제 다른 체인에 흡수되지 않아요</p>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="flex items-center gap-4">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gold-400 text-2xl font-bold text-ink-950 ${a('ev-pulse')}`}>!</span>
        <div>
          <p className="text-xs font-semibold tracking-wide text-gold-300">종료 조건 달성</p>
          <p className="text-lg font-bold text-white">이제 게임 종료를 선언할 수 있어요</p>
          <p className="text-sm text-slate-400">자기 차례의 주식 사기 단계에서 &lsquo;게임 종료 선언&rsquo;을 고르면 최종 정산해요</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[4.25rem] z-[45] flex justify-center px-3">
      <div
        key={popup.key}
        role="status"
        aria-live="assertive"
        onClick={onClose}
        className={`pointer-events-auto relative w-full max-w-[440px] cursor-pointer overflow-hidden rounded-2xl border bg-ink-900/97 p-4 shadow-[0_24px_70px_-12px_rgba(0,0,0,.85)] backdrop-blur ${a('ev-in')}`}
        style={{ borderColor: `${accent}99` }}
      >
        {body}
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-ink-800">
          <div className="ev-progress h-full" style={{ background: accent, animationDuration: `${DURATION[popup.kind]}ms` }} />
        </div>
      </div>
    </div>
  );
}
