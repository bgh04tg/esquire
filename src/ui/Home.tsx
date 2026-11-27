import { useState } from 'react';
import { CHAINS } from '../engine/constants';
import { Btn, Logo } from './common';

export function Home({
  nick,
  setNick,
  onNew,
  onResume,
  canResume,
  onRules,
  onTutorial,
  onChat,
}: {
  onChat: () => void;
  onTutorial: () => void;
  nick: string;
  setNick: (s: string) => void;
  onNew: () => void;
  onResume: () => void;
  canResume: boolean;
  onRules: () => void;
}) {
  const [touched, setTouched] = useState(false);
  const bad = touched && nick.trim().length === 0;
  return (
    <div className="relative flex min-h-full flex-col overflow-hidden">
      <Skyline />
      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-10">
        <Logo small />
        <div className="flex gap-1">
          <button onClick={onChat} className="rounded-lg bg-sky-500/15 px-3 py-2 text-sm font-semibold text-sky-300 hover:bg-sky-500/25">
            AI 도우미
          </button>
          <button onClick={onRules} className="rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-ink-800">
            게임 방법
          </button>
        </div>
      </header>
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-10 px-5 pb-16 lg:flex-row lg:justify-between">
        <section className="max-w-lg text-center lg:text-left">
          <p className="mb-3 text-xs font-semibold tracking-[0.35em] text-gold-400">HOTEL CHAIN STOCK GAME</p>
          <h1 className="text-4xl font-bold leading-tight text-white sm:text-5xl">
            호텔 체인을 세우고
            <br />
            합병해서 <span className="text-gold-400">부자</span>가 되세요
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-400">
            타일을 놓아 체인을 키우고, 커질 체인의 주식을 미리 사 두세요. 합병 때 1·2대 주주가 되면 큰 보너스를 받습니다. 2~6명이 사람과
            AI를 섞어 즐길 수 있어요.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
            {CHAINS.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-ink-800 px-3 py-1 text-xs text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                {c.name}
              </span>
            ))}
          </div>
        </section>

        <section className="w-full max-w-sm rounded-3xl border border-ink-700 bg-ink-900/85 p-6 shadow-2xl backdrop-blur">
          <label className="mb-2 block text-sm font-medium text-slate-300" htmlFor="nick">
            닉네임
          </label>
          <input
            id="nick"
            value={nick}
            maxLength={12}
            onChange={(e) => setNick(e.target.value)}
            onBlur={() => setTouched(true)}
            placeholder="예: 민수"
            className={`h-12 w-full rounded-xl border bg-ink-950 px-4 text-base text-white outline-none focus:border-gold-400 ${bad ? 'border-rose-500' : 'border-ink-600'}`}
          />
          {bad && <p className="mt-1 text-xs text-rose-400">닉네임을 입력해 주세요</p>}
          <div className="mt-5 flex flex-col gap-2.5">
            {canResume && (
              <Btn variant="soft" onClick={onResume}>
                하던 게임 이어하기
              </Btn>
            )}
            <Btn
              onClick={() => {
                setTouched(true);
                if (nick.trim()) onNew();
              }}
            >
              새 게임 만들기 (이 기기에서)
            </Btn>
            <Btn variant="soft" onClick={onTutorial}>
              튜토리얼 (처음이라면 5분)
            </Btn>
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="ghost" disabled title="서버 연동 후 제공돼요">
                온라인 방 만들기
              </Btn>
              <Btn variant="ghost" disabled title="서버 연동 후 제공돼요">
                방 코드로 입장
              </Btn>
            </div>
            <p className="text-center text-xs text-slate-500">온라인 대전은 서버 연동 후 열려요. 지금은 AI·같은 기기 친구와 플레이할 수 있어요.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

function Skyline() {
  // 장식용 도시 실루엣
  const bars = [38, 62, 45, 80, 52, 95, 40, 70, 58, 88, 46, 66, 74, 50, 84, 42, 60, 92, 48, 72];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#1b2a4a_0%,_#070b16_60%)]" />
      <div className="absolute inset-x-0 bottom-0 flex h-56 items-end gap-1 px-2 opacity-40">
        {bars.map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-t-sm"
            style={{ height: `${h}%`, background: `linear-gradient(to top, #0c1324, ${CHAINS[i % 7].color}55)` }}
          />
        ))}
      </div>
    </div>
  );
}
