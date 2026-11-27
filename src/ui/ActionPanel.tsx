// 지금 단계에서 내가 할 일을 보여 주는 패널 (놓기 / 창립 / 생존 체인 / 주식 처리 / 구매)
import { useEffect, useState } from 'react';
import { josa, CHAIN_BY_ID, CHAIN_IDS, ChainId, MAX_BUY_PER_TURN, TIER_LABEL, stockPrice, tileLabel, won } from '../engine/constants';
import { Action, GameState, actingPlayer, bonusAmounts, canDeclareEnd, chainSizes, describeTile, isPlayable } from '../engine/engine';
import { Btn, ChainChip, Stepper } from './common';
import { DIFF_LABEL } from './settings';

export function ActionPanel({
  state,
  viewer,
  selected,
  onPlace,
  send,
}: {
  state: GameState;
  viewer: number;
  selected: number | null;
  onPlace: () => void;
  send: (a: Action) => void;
}) {
  const acting = actingPlayer(state);
  if (acting === null) return null;
  const actor = state.players[acting];
  const mine = acting === viewer && !actor.isAI;

  if (!mine) {
    return (
      <Card title={`${actor.name}${actor.isAI ? ` (AI · ${DIFF_LABEL[actor.difficulty]})` : ''} 차례`}>
        <p className="flex items-center gap-2 text-sm text-slate-400">
          <Dots /> {PHASE_WAIT[state.phase]}
        </p>
      </Card>
    );
  }

  switch (state.phase) {
    case 'place':
      return (
        <Card title="타일 놓기" hint="손패에서 타일을 고르고 한 번 더 누르거나 ‘놓기’를 누르세요">
          {selected !== null ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-lg font-bold text-gold-300">{tileLabel(selected)}</div>
                <div className={`text-sm ${isPlayable(state, selected) ? 'text-slate-300' : 'text-rose-300'}`}>{describeTile(state, selected)}</div>
              </div>
              <Btn onClick={onPlace} disabled={!isPlayable(state, selected)} className="px-6">
                놓기
              </Btn>
            </div>
          ) : (
            <p className="text-sm text-slate-400">손패에서 놓을 타일을 고르세요. 금색 테두리 칸이 내 타일 위치예요.</p>
          )}
        </Card>
      );
    case 'found':
      return (
        <Card title="새 체인 창립" hint="이름을 붙일 체인을 고르세요. 주식 1장을 무료로 받아요">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {state.found!.options.map((c) => (
              <ChainButton key={c} chain={c} onClick={() => send({ type: 'found', chain: c })} sub={`${TIER_LABEL[CHAIN_BY_ID[c].tier]} · 2칸 ${won(stockPrice(c, 2))}`} />
            ))}
          </div>
        </Card>
      );
    case 'survivor': {
      const sizes = chainSizes(state);
      return (
        <Card title="살아남을 체인 고르기" hint="크기가 같은 체인끼리 합병돼요. 남길 체인을 고르세요">
          <div className="grid grid-cols-2 gap-2">
            {state.merger!.candidates.map((c) => (
              <ChainButton key={c} chain={c} onClick={() => send({ type: 'survivor', chain: c })} sub={`${sizes[c]}칸 · 내 주식 ${state.players[viewer].stocks[c]}장`} />
            ))}
          </div>
        </Card>
      );
    }
    case 'dispose':
      return <DisposePanel state={state} viewer={viewer} send={send} />;
    case 'buy':
      return <BuyPanel state={state} viewer={viewer} send={send} />;
    default:
      return null;
  }
}

const PHASE_WAIT: Record<string, string> = {
  place: '타일을 고르는 중…',
  found: '새 체인을 고르는 중…',
  survivor: '살아남을 체인을 고르는 중…',
  dispose: '합병된 주식을 처리하는 중…',
  buy: '주식을 사는 중…',
  over: '',
};

function DisposePanel({ state, viewer, send }: { state: GameState; viewer: number; send: (a: Action) => void }) {
  const m = state.merger!;
  const d = m.defuncts[m.index];
  const survivor = m.survivor!;
  const have = state.players[viewer].stocks[d.chain];
  const [sell, setSell] = useState(0);
  const [trade, setTrade] = useState(0);
  useEffect(() => {
    setSell(0);
    setTrade(0);
  }, [d.chain, viewer]);
  const price = stockPrice(d.chain, d.size);
  const maxTrade = Math.min(Math.floor((have - sell) / 2) * 2, state.bank[survivor] * 2);
  const hold = have - sell - trade;
  return (
    <Card
      title={`${CHAIN_BY_ID[d.chain].name} 주식 처리`}
      hint={`${josa(CHAIN_BY_ID[d.chain].name, '이가')} ${CHAIN_BY_ID[survivor].name}에 흡수됐어요. 가진 ${have}장을 어떻게 할까요?`}
    >
      <div className="space-y-2">
        <Line label={`매도 (1장 ${won(price)})`} right={<Stepper label="매도" value={sell} max={have - trade} onChange={setSell} />} />
        <Line
          label={`교환 (2장 → ${CHAIN_BY_ID[survivor].name} 1장)`}
          right={<Stepper label="교환" value={trade} step={2} max={Math.max(trade, maxTrade)} onChange={setTrade} />}
        />
        <Line label="보유 (다시 창립될 때를 기다림)" right={<span className="w-[7.5rem] text-center font-semibold tabular-nums">{hold}</span>} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn variant="ghost" onClick={() => { setSell(have); setTrade(0); }} className="flex-1">
          전부 매도
        </Btn>
        <Btn
          variant="ghost"
          onClick={() => {
            const t = Math.min(Math.floor(have / 2) * 2, state.bank[survivor] * 2);
            setTrade(t);
            setSell(have - t);
          }}
          className="flex-1"
        >
          최대 교환
        </Btn>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink-700 pt-3 text-sm">
        <span className="text-slate-400">
          받는 돈 <b className="text-gold-300">{won(sell * price)}</b>
          {trade > 0 && ` · ${CHAIN_BY_ID[survivor].name} +${trade / 2}장`}
        </span>
        <Btn onClick={() => send({ type: 'dispose', sell, trade })} className="px-6">
          확정
        </Btn>
      </div>
    </Card>
  );
}

function BuyPanel({ state, viewer, send }: { state: GameState; viewer: number; send: (a: Action) => void }) {
  const sizes = chainSizes(state);
  const me = state.players[viewer];
  const [cart, setCart] = useState<Partial<Record<ChainId, number>>>({});
  const [endGame, setEndGame] = useState(false);
  useEffect(() => {
    setCart({});
    setEndGame(false);
  }, [state.turn]);
  const active = CHAIN_IDS.filter((c) => sizes[c] > 0);
  const count = Object.values(cart).reduce((a, b) => a + (b ?? 0), 0);
  const cost = active.reduce((a, c) => a + (cart[c] ?? 0) * stockPrice(c, sizes[c]), 0);
  const left = me.cash - cost;
  const canEnd = canDeclareEnd(state);
  return (
    <Card title="주식 사기" hint={`한 턴에 최대 ${MAX_BUY_PER_TURN}장 · 안 사도 돼요`}>
      {active.length === 0 ? (
        <p className="text-sm text-slate-400">아직 보드에 체인이 없어 살 수 있는 주식이 없어요.</p>
      ) : (
        <ul className="space-y-1.5">
          {active.map((c) => {
            const price = stockPrice(c, sizes[c]);
            const n = cart[c] ?? 0;
            const max = Math.min(n + (MAX_BUY_PER_TURN - count), state.bank[c], n + Math.floor(left / price));
            const lead = majority(state, c, viewer);
            return (
              <li key={c} className="flex items-center gap-2 rounded-xl bg-ink-850 px-2.5 py-1.5">
                <ChainChip chain={c} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-slate-100">
                    {CHAIN_BY_ID[c].name} <span className="text-xs text-slate-500">{sizes[c]}칸</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {won(price)} · 내 {me.stocks[c]}장 · 남음 {state.bank[c]}
                    {lead && <span className="ml-1 text-gold-300">{lead}</span>}
                  </div>
                </div>
                <Stepper label={`${CHAIN_BY_ID[c].name} 구매`} value={n} max={Math.max(n, max)} onChange={(v) => setCart({ ...cart, [c]: v })} />
              </li>
            );
          })}
        </ul>
      )}
      {canEnd && (
        <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-xl border border-gold-500/40 bg-gold-500/10 p-3 text-sm">
          <input type="checkbox" checked={endGame} onChange={(e) => setEndGame(e.target.checked)} className="h-5 w-5 accent-[#eac66b]" />
          <span>
            <b className="text-gold-300">게임 종료 선언</b>
            <span className="block text-xs text-slate-400">종료 조건을 채웠어요. 이번 턴을 끝으로 최종 정산합니다</span>
          </span>
        </label>
      )}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink-700 pt-3 text-sm">
        <span className="text-slate-400">
          {count}장 · <b className="text-slate-100">{won(cost)}</b>
          <span className="block text-xs">남는 현금 {won(left)}</span>
        </span>
        <Btn onClick={() => send({ type: 'buy', purchases: cart, endGame })} className="px-6">
          {endGame ? '종료하고 정산' : count ? '구매하고 턴 끝내기' : '턴 끝내기'}
        </Btn>
      </div>
    </Card>
  );
}

function majority(state: GameState, chain: ChainId, viewer: number): string {
  const mine = state.players[viewer].stocks[chain];
  if (!mine) return '';
  const higher = state.players.filter((p) => p.id !== viewer && p.stocks[chain] > mine).length;
  const tie = state.players.some((p) => p.id !== viewer && p.stocks[chain] === mine);
  if (higher === 0) return tie ? '· 1대 공동' : '· 1대 주주';
  if (higher === 1) return '· 2대 주주';
  return '';
}

function ChainButton({ chain, onClick, sub }: { chain: ChainId; onClick: () => void; sub: string }) {
  const c = CHAIN_BY_ID[chain];
  return (
    <button onClick={onClick} className="flex min-h-14 items-center gap-2 rounded-xl border border-ink-600 bg-ink-850 p-2.5 text-left hover:border-gold-400">
      <ChainChip chain={chain} />
      <span>
        <span className="block text-sm font-semibold text-white">{c.name}</span>
        <span className="block text-[11px] text-slate-400">{sub}</span>
      </span>
    </button>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="pop-in rounded-2xl border border-ink-700 bg-ink-900 p-3.5 sm:p-4">
      <h2 className="font-semibold text-white">{title}</h2>
      {hint && <p className="mb-3 mt-0.5 text-xs text-slate-400">{hint}</p>}
      {!hint && <div className="mb-2" />}
      {children}
    </section>
  );
}

function Line({ label, right }: { label: string; right: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-ink-850 px-3 py-1.5">
      <span className="text-sm text-slate-300">{label}</span>
      {right}
    </div>
  );
}

function Dots() {
  return (
    <span className="inline-flex gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold-400" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  );
}

export function bonusPreview(state: GameState, chain: ChainId) {
  return bonusAmounts(state.rules, chain, chainSizes(state)[chain]);
}
