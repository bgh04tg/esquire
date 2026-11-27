// 게임 화면의 정보 패널들: 플레이어 현황, 주식 시장, 게임 로그, 체인 정보
import { CHAINS, CHAIN_BY_ID, ChainId, SAFE_SIZE, STOCKS_PER_CHAIN, TIER_LABEL, stockPrice, won } from '../engine/constants';
import { GameState, actingPlayer, bonusAmounts, chainSizes, netWorth } from '../engine/engine';
import { ChainChip, Modal } from './common';
import { DIFF_LABEL } from './settings';

export function PlayersPanel({ state, viewer, open }: { state: GameState; viewer: number; open: boolean }) {
  const acting = actingPlayer(state);
  const sizes = chainSizes(state);
  return (
    <ul className="flex flex-col gap-2">
      {state.players.map((p) => {
        const visible = open || p.id === viewer;
        const held = CHAINS.filter((c) => p.stocks[c.id] > 0);
        return (
          <li
            key={p.id}
            className={`rounded-xl border p-3 ${acting === p.id ? 'border-gold-400 bg-gold-500/10' : 'border-ink-700 bg-ink-850'}`}
          >
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold text-slate-100">{p.name}</span>
              {p.id === viewer && !p.isAI && <span className="rounded bg-gold-500/20 px-1.5 text-[10px] text-gold-300">나</span>}
              {p.isAI && <span className="rounded bg-ink-700 px-1.5 text-[10px] text-slate-300">AI · {DIFF_LABEL[p.difficulty]}</span>}
              {acting === p.id && <span className="ml-auto text-[10px] font-semibold text-gold-300">차례</span>}
            </div>
            <div className="mt-1 flex items-baseline justify-between text-sm">
              <span className="tabular-nums text-slate-200">{won(p.cash)}</span>
              {visible && <span className="text-[11px] tabular-nums text-slate-500">자산 {won(netWorth(state, p.id))}</span>}
            </div>
            <div className="mt-1.5 flex min-h-5 flex-wrap gap-1">
              {!visible ? (
                <span className="text-[11px] text-slate-500">보유 주식 비공개</span>
              ) : held.length === 0 ? (
                <span className="text-[11px] text-slate-500">보유 주식 없음</span>
              ) : (
                held.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1 rounded-md bg-ink-800 py-0.5 pl-0.5 pr-1.5 text-[11px] tabular-nums">
                    <ChainChip chain={c.id} size="sm" dim={sizes[c.id] === 0} />
                    {p.stocks[c.id]}
                  </span>
                ))
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function MarketPanel({
  state,
  viewer,
  open,
  onChainClick,
}: {
  state: GameState;
  viewer: number;
  open: boolean;
  onChainClick: (c: ChainId) => void;
}) {
  const sizes = chainSizes(state);
  return (
    <div className="overflow-hidden rounded-xl border border-ink-700">
      <table className="w-full text-xs">
        <thead className="bg-ink-850 text-slate-400">
          <tr>
            <th className="px-2 py-2 text-left font-medium">체인</th>
            <th className="px-1 py-2 text-right font-medium">크기</th>
            <th className="px-1 py-2 text-right font-medium">주가</th>
            <th className="px-1 py-2 text-right font-medium">남음</th>
            <th className="px-2 py-2 text-right font-medium">내 주식</th>
          </tr>
        </thead>
        <tbody>
          {CHAINS.map((c) => {
            const size = sizes[c.id];
            const active = size > 0;
            return (
              <tr
                key={c.id}
                onClick={() => onChainClick(c.id)}
                className={`cursor-pointer border-t border-ink-800 hover:bg-ink-800 ${active ? '' : 'text-slate-500'}`}
              >
                <td className="px-2 py-2">
                  <div className="flex items-center gap-1.5">
                    <ChainChip chain={c.id} size="sm" dim={!active} />
                    <span className={active ? 'text-slate-100' : ''}>{c.name}</span>
                    <span className="text-[10px] text-slate-500">{TIER_LABEL[c.tier]}</span>
                    {size >= SAFE_SIZE && <span className="rounded bg-emerald-500/20 px-1 text-[10px] text-emerald-300">안전</span>}
                  </div>
                </td>
                <td className="px-1 py-2 text-right tabular-nums">{active ? size : '–'}</td>
                <td className="px-1 py-2 text-right tabular-nums">{active ? won(stockPrice(c.id, size)) : '–'}</td>
                <td className="px-1 py-2 text-right tabular-nums">{state.bank[c.id]}</td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums text-gold-300">{state.players[viewer].stocks[c.id] || ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!open && <p className="border-t border-ink-800 px-2 py-1.5 text-[10px] text-slate-500">다른 사람의 보유량은 비공개 설정이에요</p>}
    </div>
  );
}

const KIND_COLOR: Record<string, string> = {
  merge: 'text-rose-300',
  found: 'text-emerald-300',
  bonus: 'text-gold-300',
  end: 'text-gold-300 font-semibold',
  buy: 'text-sky-300',
};

export function LogPanel({ state }: { state: GameState }) {
  const items = [...state.log].reverse().slice(0, 80);
  return (
    <ol className="flex flex-col gap-1.5 text-xs leading-snug" aria-live="polite">
      {items.map((l) => (
        <li key={l.id} className={KIND_COLOR[l.kind] ?? 'text-slate-400'}>
          {l.text}
        </li>
      ))}
    </ol>
  );
}

export function ChainInfo({
  state,
  chain,
  onClose,
  open,
}: {
  state: GameState;
  chain: ChainId | null;
  onClose: () => void;
  open: boolean;
}) {
  if (!chain) return null;
  const c = CHAIN_BY_ID[chain];
  const size = chainSizes(state)[chain];
  const price = stockPrice(chain, size);
  const b = bonusAmounts(state.rules, chain, size);
  const holders = state.players.filter((p) => p.stocks[chain] > 0).sort((a, b2) => b2.stocks[chain] - a.stocks[chain]);
  return (
    <Modal open={!!chain} onClose={onClose} title={`${c.name} 체인`}>
      <div className="flex items-center gap-3">
        <ChainChip chain={chain} />
        <div className="text-sm text-slate-300">
          {TIER_LABEL[c.tier]} · {size > 0 ? `${size}칸 · 1주 ${won(price)}` : '아직 창립되지 않음'}
          {size >= SAFE_SIZE && <span className="ml-2 text-emerald-300">안전 체인</span>}
        </div>
      </div>
      {size > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          <Stat label="1대 주주 보너스" value={won(b.primary)} />
          <Stat label="2대 주주 보너스" value={won(b.secondary)} />
          {state.rules === 'tycoon' ? <Stat label="3대 주주 보너스" value={won(b.tertiary)} /> : <Stat label="은행 남은 주식" value={`${state.bank[chain]} / ${STOCKS_PER_CHAIN}`} />}
        </div>
      )}
      <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-200">주주 현황</h3>
      {!open ? (
        <p className="text-sm text-slate-500">보유 주식 비공개 설정이에요</p>
      ) : holders.length === 0 ? (
        <p className="text-sm text-slate-500">아직 주주가 없어요</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {holders.map((p, i) => (
            <li key={p.id} className="flex justify-between rounded-lg bg-ink-850 px-3 py-2">
              <span>
                <span className="mr-2 text-slate-500">{i + 1}</span>
                {p.name}
              </span>
              <span className="tabular-nums">{p.stocks[chain]}장</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink-850 p-2.5">
      <div className="text-slate-500">{label}</div>
      <div className="mt-1 font-semibold tabular-nums text-slate-100">{value}</div>
    </div>
  );
}
