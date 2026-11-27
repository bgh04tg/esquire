import { useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS } from '../engine/constants';
import type { Difficulty, RuleSet } from '../engine/engine';
import { Btn } from './common';
import { AI_NAMES, DIFF_LABEL, GameOptions, SeatSetup } from './settings';

export function Setup({
  nick,
  initialSeats,
  initialOptions,
  onBack,
  onStart,
}: {
  nick: string;
  initialSeats: SeatSetup[];
  initialOptions: GameOptions;
  onBack: () => void;
  onStart: (seats: SeatSetup[], options: GameOptions) => void;
}) {
  const [seats, setSeats] = useState<SeatSetup[]>(() => {
    const s = initialSeats.length ? initialSeats : defaultSeats(4);
    return s.map((x, i) => (i === 0 ? { ...x, kind: 'human', name: nick } : x));
  });
  const [opt, setOpt] = useState<GameOptions>(initialOptions);

  const setCount = (n: number) => {
    setSeats((prev) => {
      const next = prev.slice(0, n);
      while (next.length < n) next.push({ kind: 'ai', name: AI_NAMES[next.length] ?? `AI ${next.length}`, difficulty: 'normal' });
      return next;
    });
  };
  const upd = (i: number, patch: Partial<SeatSetup>) => setSeats((prev) => prev.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const names = seats.map((s) => s.name.trim());
  const dupe = names.some((n, i) => n && names.indexOf(n) !== i);
  const empty = names.some((n) => !n);
  const humans = seats.filter((s) => s.kind === 'human').length;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pb-28 pt-4 sm:px-6">
      <header className="mb-4 flex items-center gap-3">
        <button onClick={onBack} className="h-10 w-10 rounded-lg text-xl text-slate-300 hover:bg-ink-800" aria-label="뒤로">
          ←
        </button>
        <div>
          <h1 className="text-xl font-semibold text-white">대기실</h1>
          <p className="text-xs text-slate-400">이 기기에서 플레이 · 자리와 룰을 정하세요</p>
        </div>
      </header>

      <section className="rounded-2xl border border-ink-700 bg-ink-900 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-100">자리 수</h2>
          <div className="flex gap-1" role="radiogroup" aria-label="자리 수">
            {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={seats.length === n}
                onClick={() => setCount(n)}
                className={`h-10 w-10 rounded-lg text-sm font-semibold ${seats.length === n ? 'bg-gold-400 text-ink-950' : 'bg-ink-800 text-slate-300 hover:bg-ink-700'}`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <ul className="flex flex-col gap-2">
          {seats.map((s, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-ink-850 p-2.5 sm:flex-nowrap">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-700 text-sm font-bold text-slate-300">{i + 1}</span>
              <div className="flex shrink-0 overflow-hidden rounded-lg border border-ink-600 text-sm">
                {(['human', 'ai'] as const).map((k) => (
                  <button
                    key={k}
                    disabled={i === 0}
                    onClick={() => upd(i, { kind: k, name: k === 'ai' ? AI_NAMES[i] : `플레이어${i + 1}` })}
                    className={`h-9 px-3 ${s.kind === k ? 'bg-ink-600 text-white' : 'text-slate-400 hover:bg-ink-800'} disabled:cursor-default`}
                  >
                    {k === 'human' ? '사람' : 'AI'}
                  </button>
                ))}
              </div>
              <input
                value={s.name}
                maxLength={12}
                disabled={i === 0}
                onChange={(e) => upd(i, { name: e.target.value })}
                aria-label={`${i + 1}번 자리 이름`}
                className="h-9 min-w-0 flex-1 rounded-lg border border-ink-600 bg-ink-950 px-3 text-sm text-white outline-none focus:border-gold-400 disabled:opacity-70"
              />
              {s.kind === 'ai' && (
                <select
                  value={s.difficulty}
                  onChange={(e) => upd(i, { difficulty: e.target.value as Difficulty })}
                  aria-label={`${i + 1}번 AI 난이도`}
                  className="h-9 shrink-0 rounded-lg border border-ink-600 bg-ink-950 px-2 text-sm text-white"
                >
                  {(['easy', 'normal', 'hard'] as const).map((d) => (
                    <option key={d} value={d}>
                      AI · {DIFF_LABEL[d]}
                    </option>
                  ))}
                </select>
              )}
              {i === 0 && <span className="shrink-0 rounded-md bg-gold-500/15 px-2 py-1 text-xs text-gold-300">나</span>}
            </li>
          ))}
        </ul>
        {humans > 1 && (
          <p className="mt-3 text-xs text-slate-400">사람이 2명 이상이면 차례마다 &lsquo;화면 넘기기&rsquo; 안내가 나와 서로의 손패를 가려 줘요.</p>
        )}
        {dupe && <p className="mt-2 text-xs text-rose-400">이름이 겹치지 않게 해 주세요</p>}
      </section>

      <section className="mt-4 rounded-2xl border border-ink-700 bg-ink-900 p-4 sm:p-5">
        <h2 className="mb-3 font-semibold text-slate-100">룰</h2>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="룰">
          {(
            [
              ['classic', 'Classic', '1·2대 주주 보너스, 전통 룰'],
              ['tycoon', 'Tycoon', '3대 주주까지 보너스, 초보자 추천'],
              ['lloyds', "Lloyd's", '준비 중'],
            ] as const
          ).map(([id, label, desc]) => {
            const disabled = id === 'lloyds';
            const on = opt.rules === id;
            return (
              <button
                key={id}
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => setOpt({ ...opt, rules: id as RuleSet })}
                className={`rounded-xl border p-3 text-left transition ${on ? 'border-gold-400 bg-gold-500/10' : 'border-ink-600 hover:bg-ink-800'} disabled:opacity-40`}
              >
                <div className="font-semibold text-white">{label}</div>
                <div className="mt-0.5 text-xs text-slate-400">{desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-ink-700 bg-ink-900 p-4 sm:p-5">
        <h2 className="mb-2 font-semibold text-slate-100">옵션</h2>
        <Toggle label="보유 주식 공개" desc="다른 사람의 주식 수를 볼 수 있어요 (원작 규칙)" on={opt.openHoldings} set={(v) => setOpt({ ...opt, openHoldings: v })} />
        <Toggle label="애니메이션" desc="건물이 솟아오르고 합병 때 색이 바뀌는 효과" on={opt.animations} set={(v) => setOpt({ ...opt, animations: v })} />
        <Row label="AI 속도">
          {(['fast', 'normal', 'slow'] as const).map((k) => (
            <Seg key={k} on={opt.aiSpeed === k} onClick={() => setOpt({ ...opt, aiSpeed: k })}>
              {{ fast: '빠름', normal: '보통', slow: '느림' }[k]}
            </Seg>
          ))}
        </Row>
        <Row label="보드 보기">
          {(['3d', '2d'] as const).map((k) => (
            <Seg key={k} on={opt.view === k} onClick={() => setOpt({ ...opt, view: k })}>
              {k.toUpperCase()}
            </Seg>
          ))}
        </Row>
      </section>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-ink-700 bg-ink-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="text-sm text-slate-400">
            {seats.length}자리 · 사람 {humans} · AI {seats.length - humans}
          </span>
          <Btn disabled={dupe || empty} onClick={() => onStart(seats.map((s) => ({ ...s, name: s.name.trim() })), opt)} className="px-8">
            게임 시작
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function defaultSeats(n: number): SeatSetup[] {
  return Array.from({ length: n }, (_, i) =>
    i === 0 ? { kind: 'human', name: '', difficulty: 'normal' } : { kind: 'ai', name: AI_NAMES[i], difficulty: 'normal' },
  );
}

function Toggle({ label, desc, on, set }: { label: string; desc: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-ink-800 py-3 last:border-0">
      <div>
        <div className="text-sm text-slate-100">{label}</div>
        <div className="text-xs text-slate-500">{desc}</div>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => set(!on)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-gold-400' : 'bg-ink-600'}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-6' : 'left-1'}`} />
      </button>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-ink-800 py-3 last:border-0">
      <div className="text-sm text-slate-100">{label}</div>
      <div className="flex gap-1">{children}</div>
    </div>
  );
}

function Seg({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`h-9 rounded-lg px-3 text-sm ${on ? 'bg-ink-600 text-white' : 'text-slate-400 hover:bg-ink-800'}`}>
      {children}
    </button>
  );
}
