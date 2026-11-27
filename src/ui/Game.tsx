// 게임 화면: 기기에 따라 PC 3단 / 태블릿 2단 / 모바일 1단으로 배치한다
import { Component, ReactNode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chooseAIAction } from '../engine/ai';
import { ChainId, tileLabel, won } from '../engine/constants';
import { Action, GameState, RuleError, actingPlayer, describeTile, isPlayable } from '../engine/engine';
import { LocalTransport } from '../net/transport';
import { ActionPanel } from './ActionPanel';
import { ChatPanel } from './ChatPanel';
import { EventPopup, useEventPopups } from './EventPopup';
import Board2D from './Board2D';
import { Btn, Logo, Modal } from './common';
import { ChainInfo, LogPanel, MarketPanel, PlayersPanel } from './Panels';
import { TUTORIAL_STEPS, tutorialAI } from './tutorial';
import { AI_DELAY, GameOptions, KEYS, hasWebGL, save, useDevice, usePortrait } from './settings';

const Board3D = lazy(() => import('./Board3D'));

const PHASE_LABEL: Record<string, string> = {
  place: '타일 놓기',
  found: '체인 창립',
  survivor: '생존 체인 선택',
  dispose: '합병 주식 처리',
  buy: '주식 사기',
  over: '게임 종료',
};

type Tab = 'market' | 'players' | 'log';

export function Game({
  initial,
  options,
  onExit,
  onRestart,
  onRules,
  tutorial = false,
  onTutorialDone,
}: {
  initial: GameState;
  options: GameOptions;
  onExit: () => void;
  onRestart: () => void;
  onRules: () => void;
  tutorial?: boolean;
  onTutorialDone?: (to: 'setup' | 'home') => void;
}) {
  const device = useDevice();
  const portrait = usePortrait();
  const transport = useMemo(() => new LocalTransport(initial), [initial]);
  const [state, setState] = useState(initial);
  useEffect(() => transport.subscribe(setState) as () => void, [transport]);

  const humans = state.players.filter((p) => !p.isAI);
  const acting = actingPlayer(state);
  const actingHuman = acting !== null && !state.players[acting].isAI;
  const [viewer, setViewer] = useState(() => (actingHuman ? acting! : humans[0]?.id ?? 0));
  const [curtain, setCurtain] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [chainInfo, setChainInfo] = useState<ChainId | null>(null);
  const [view, setView] = useState<'3d' | '2d'>(() => (options.view === '3d' && hasWebGL() ? '3d' : '2d'));
  const [resetKey, setResetKey] = useState(0);
  const [tab, setTab] = useState<Tab>('market');
  const [sheet, setSheet] = useState<Tab | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [showResult, setShowResult] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [tStep, setTStep] = useState(0);
  const [tHidden, setTHidden] = useState(false);
  const scriptUsed = useRef(0);
  const { popup, dismiss: dismissPopup } = useEventPopups(state);
  // 창립·합병 팝업이 떠 있는 동안 AI는 잠깐 기다린다
  const popupBusy = !!popup && (popup.kind === 'merge' || popup.kind === 'found');
  const step = tutorial ? TUTORIAL_STEPS[tStep] : null;

  // 튜토리얼: 조건을 채우면 다음 단계로
  useEffect(() => {
    if (!tutorial) return;
    let i = tStep;
    while (i < TUTORIAL_STEPS.length - 1 && TUTORIAL_STEPS[i].done?.(state)) i++;
    if (i !== tStep) {
      setTStep(i);
      setTHidden(false);
    }
  }, [state, tutorial, tStep]);

  // 저장 (이어하기용)
  useEffect(() => {
    if (tutorial) return;
    save(KEYS.game, state.phase === 'over' ? null : { state, options });
  }, [state, options, tutorial]);

  // 같은 기기에서 사람이 여럿이면 차례가 바뀔 때 화면을 가린다
  useEffect(() => {
    if (!actingHuman || acting === viewer) return;
    if (humans.length > 1) setCurtain(acting);
    else setViewer(acting!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acting, actingHuman]);

  // 단계가 바뀌면 선택 초기화
  useEffect(() => {
    setSelected(null);
    setCollapsed(false);
  }, [state.phase, state.turn]);

  // AI 차례
  useEffect(() => {
    if (acting === null || !state.players[acting].isAI) return;
    if (popupBusy) return;
    if (tutorial && tutorialAI(state, scriptUsed.current).action === null) return; // 코치 대본이 끝나면 멈춤
    const id = window.setTimeout(() => {
      try {
        const cur = transport.getState();
        if (tutorial) {
          const r = tutorialAI(cur, scriptUsed.current);
          if (!r.action) return;
          scriptUsed.current = r.used;
          transport.send(acting, r.action);
        } else transport.send(acting, chooseAIAction(cur));
      } catch (e) {
        console.error(e);
      }
    }, tutorial ? 1200 : AI_DELAY[options.aiSpeed]);
    return () => window.clearTimeout(id);
  }, [state.version, acting, transport, options.aiSpeed, state.players, tutorial, state, popupBusy]);

  const send = useCallback(
    (a: Action) => {
      if (acting === null) return;
      if (step) {
        if (step.manual) {
          setToast('먼저 안내를 읽고 ‘다음’을 눌러 주세요');
          return;
        }
        const msg = step.allow?.(state, a);
        if (msg) {
          setToast(msg);
          return;
        }
      }
      try {
        transport.send(acting, a);
      } catch (e) {
        setToast(e instanceof RuleError ? e.message : '문제가 생겼어요. 다시 시도해 주세요');
      }
    },
    [acting, transport, step, state],
  );

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const myTurnToPlace = state.phase === 'place' && acting === viewer && actingHuman && curtain === null;
  const hand = state.players[viewer]?.hand ?? [];

  const place = useCallback(
    (tile: number) => {
      if (!myTurnToPlace) return;
      if (!isPlayable(state, tile)) {
        setSelected(tile);
        setToast(describeTile(state, tile));
        return;
      }
      send({ type: 'place', tile });
    },
    [myTurnToPlace, state, send],
  );

  const pickHand = (tile: number) => {
    if (!myTurnToPlace) {
      setSelected(tile === selected ? null : tile);
      return;
    }
    if (selected === tile) place(tile);
    else setSelected(tile);
  };

  const onCellClick = (tile: number) => {
    if (hand.includes(tile)) {
      if (myTurnToPlace && selected === tile) place(tile);
      else setSelected(tile);
    }
  };

  // PC 단축키: 1~6 손패 선택, Enter 놓기
  const keyRef = useRef({ hand, selected, place, myTurnToPlace });
  keyRef.current = { hand, selected, place, myTurnToPlace };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const r = keyRef.current;
      const n = Number(e.key);
      if (n >= 1 && n <= 6 && r.hand[n - 1] !== undefined) setSelected(r.hand[n - 1]);
      if (e.key === 'Enter' && r.myTurnToPlace && r.selected !== null) r.place(r.selected);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const open = options.openHoldings;
  const focus = device === 'mobile' && selected !== null ? selected : null;

  const board = (
    <div className="relative h-full min-h-0 w-full overflow-hidden rounded-2xl border border-ink-700 bg-[#0b1222]">
      {view === '3d' ? (
        <BoardBoundary fallback={<Board2D state={state} hand={hand} selected={selected} onCellClick={onCellClick} onChainClick={setChainInfo} />}>
          <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-slate-500">3D 보드를 불러오는 중…</div>}>
            <Board3D
              state={state}
              hand={curtain === null ? hand : []}
              selected={selected}
              onCellClick={onCellClick}
              onChainClick={setChainInfo}
              animations={options.animations}
              device={device}
              resetKey={resetKey}
              focus={focus}
              onLost={() => {
                setView('2d');
                setToast('3D 화면에 문제가 생겨 2D 보드로 바꿨어요');
              }}
            />
          </Suspense>
        </BoardBoundary>
      ) : (
        <Board2D state={state} hand={curtain === null ? hand : []} selected={selected} onCellClick={onCellClick} onChainClick={setChainInfo} />
      )}
      <div className="absolute right-2 top-2 flex gap-1.5">
        {view === '3d' && (
          <button onClick={() => setResetKey((k) => k + 1)} className="h-9 rounded-lg bg-ink-900/85 px-3 text-xs text-slate-200 backdrop-blur hover:bg-ink-800">
            기본 시점
          </button>
        )}
        <button
          onClick={() => setView(view === '3d' ? '2d' : hasWebGL() ? '3d' : '2d')}
          className="h-9 rounded-lg bg-ink-900/85 px-3 text-xs font-semibold text-gold-300 backdrop-blur hover:bg-ink-800"
          aria-label="2D/3D 보기 전환"
        >
          {view === '3d' ? '2D 보기' : '3D 보기'}
        </button>
      </div>
      {view === '3d' && device !== 'mobile' && (
        <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-slate-500">드래그: 회전 · 휠: 확대 · 건물 클릭: 체인 정보</p>
      )}
    </div>
  );

  const handBar = (
    <HandBar
      hand={curtain === null ? hand : []}
      state={state}
      selected={selected}
      onPick={pickHand}
      active={myTurnToPlace}
      cash={state.players[viewer]?.cash ?? 0}
      name={state.players[viewer]?.name ?? ''}
      hint={step?.hint ?? null}
    />
  );

  const action = curtain === null ? <ActionPanel state={state} viewer={viewer} selected={selected} onPlace={() => selected !== null && place(selected)} send={send} /> : null;

  const panel = (t: Tab) =>
    t === 'market' ? (
      <MarketPanel state={state} viewer={viewer} open={open} onChainClick={setChainInfo} />
    ) : t === 'players' ? (
      <PlayersPanel state={state} viewer={viewer} open={open} />
    ) : (
      <LogPanel state={state} />
    );

  const top = (
    <TopBar
      state={state}
      compact={device === 'mobile'}
      onRules={onRules}
      onExit={() => setConfirmExit(true)}
      onChat={() => setChatOpen((v) => !v)}
    />
  );

  const tutorialCard = step ? (
    <TutorialCard
          index={tStep}
          total={TUTORIAL_STEPS.length}
          title={step.title}
          body={step.body(state)}
          manual={!!step.manual}
          final={!!step.final}
          hidden={tHidden}
          setHidden={setTHidden}
          pc={device === 'pc'}
      inline={device === 'mobile'}
          onNext={() => setTStep((i) => Math.min(i + 1, TUTORIAL_STEPS.length - 1))}
          onDone={(to) => onTutorialDone?.(to)}
          onQuit={() => setConfirmExit(true)}
        />
  ) : null;

  let body: ReactNode;
  if (device === 'pc') {
    body = (
      <div className="grid min-h-0 flex-1 grid-cols-[250px_minmax(0,1fr)_330px] gap-3 p-3">
        <aside className="flex min-h-0 flex-col gap-3">
          <Box title="플레이어" className="max-h-[62%] overflow-y-auto scroll-thin">
            {panel('players')}
          </Box>
          <Box title="게임 로그" className="min-h-0 flex-1 overflow-y-auto scroll-thin">
            {panel('log')}
          </Box>
        </aside>
        <main className="flex min-h-0 flex-col gap-3">
          <div className="min-h-0 flex-1">{board}</div>
          {handBar}
        </main>
        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto scroll-thin pr-1">
          {action}
          <Box title="주식 시장">{panel('market')}</Box>
        </aside>
      </div>
    );
  } else if (device === 'tablet' && portrait) {
    body = (
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        <div className="min-h-0 flex-1">{board}</div>
        {handBar}
        <div className="grid h-[42%] min-h-0 shrink-0 grid-cols-2 gap-3">
          <div className="min-h-0 overflow-y-auto scroll-thin">{action}</div>
          <div className="flex min-h-0 flex-col rounded-2xl border border-ink-700 bg-ink-900">
            <Tabs tab={tab} setTab={setTab} />
            <div className="min-h-0 flex-1 overflow-y-auto p-3 scroll-thin">{panel(tab)}</div>
          </div>
        </div>
      </div>
    );
  } else if (device === 'tablet') {
    body = (
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] gap-3 p-3">
        <main className="flex min-h-0 flex-col gap-3">
          <div className="min-h-0 flex-1">{board}</div>
          {handBar}
        </main>
        <aside className="flex min-h-0 flex-col gap-3">
          <div className="max-h-[55%] shrink-0 overflow-y-auto scroll-thin">{action}</div>
          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-ink-700 bg-ink-900">
            <Tabs tab={tab} setTab={setTab} />
            <div className="min-h-0 flex-1 overflow-y-auto p-3 scroll-thin">{panel(tab)}</div>
          </div>
        </aside>
      </div>
    );
  } else {
    body = (
      <div className="flex min-h-0 flex-1 flex-col">
        {tutorialCard && <div className="px-2 pt-2">{tutorialCard}</div>}
        <div className="min-h-[180px] flex-1 px-2 pt-2">{board}</div>
        <div className="px-2 pt-2">{handBar}</div>
        {action && (
          <div className={`px-2 pt-2 ${collapsed ? '' : 'max-h-[48vh] overflow-y-auto scroll-thin'}`}>
            {state.phase !== 'place' && acting === viewer && actingHuman && (
              <button onClick={() => setCollapsed(!collapsed)} className="mb-1 w-full text-center text-[11px] text-slate-500">
                {collapsed ? '▲ 펼치기' : '▼ 접고 보드 보기'}
              </button>
            )}
            {!collapsed && action}
          </div>
        )}
        <nav className="safe-bottom mt-2 grid grid-cols-3 border-t border-ink-700 bg-ink-950">
          {(['market', 'players', 'log'] as Tab[]).map((t) => (
            <button key={t} onClick={() => setSheet(t)} className="h-12 text-sm text-slate-300 active:bg-ink-800">
              {TAB_LABEL[t]}
            </button>
          ))}
        </nav>
      </div>
    );
  }

  const result = state.phase === 'over' && state.results;

  return (
    <div className="flex h-full flex-col bg-ink-950">
      {top}
      {body}

      {sheet && (
        <Modal open onClose={() => setSheet(null)} title={TAB_LABEL[sheet]}>
          {panel(sheet)}
        </Modal>
      )}
      <ChainInfo state={state} chain={chainInfo} onClose={() => setChainInfo(null)} open={open} />

      {curtain !== null && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-ink-950 p-6 text-center">
          <Logo />
          <p className="text-2xl font-semibold text-white">{state.players[curtain].name}님 차례예요</p>
          <p className="text-sm text-slate-400">다른 사람은 화면을 보지 않도록 기기를 넘겨 주세요</p>
          <Btn
            onClick={() => {
              setViewer(curtain);
              setCurtain(null);
              setSelected(null);
            }}
            className="px-10"
          >
            준비됐어요
          </Btn>
        </div>
      )}

      <Modal open={confirmExit} onClose={() => setConfirmExit(false)} title={tutorial ? '튜토리얼을 나갈까요?' : '게임에서 나갈까요?'}>
        <p className="text-sm text-slate-300">
          {tutorial ? '튜토리얼은 저장되지 않아요. 홈에서 언제든 다시 할 수 있어요.' : '진행 상황은 이 기기에 저장돼요. 홈에서 ‘이어하기’로 돌아올 수 있어요.'}
        </p>
        <div className="mt-4 flex gap-2">
          <Btn variant="ghost" className="flex-1" onClick={() => setConfirmExit(false)}>
            계속하기
          </Btn>
          <Btn className="flex-1" onClick={onExit}>
            나가기
          </Btn>
        </div>
      </Modal>

      {result && (
        <Modal open={showResult} onClose={() => setShowResult(false)} title="최종 결과">
          <ol className="space-y-2">
            {state.results!.map((r) => {
              const p = state.players[r.player];
              return (
                <li
                  key={r.player}
                  className={`rounded-2xl border p-3 ${r.rank === 1 ? 'border-gold-400 bg-gold-500/10' : 'border-ink-700 bg-ink-850'}`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${r.rank === 1 ? 'bg-gold-400 text-ink-950' : 'bg-ink-700 text-slate-200'}`}>
                      {r.rank}
                    </span>
                    <span className="flex-1 font-semibold text-white">
                      {p.name}
                      {p.isAI && <span className="ml-1 text-xs font-normal text-slate-400">AI</span>}
                    </span>
                    <span className="text-lg font-bold tabular-nums text-gold-300">{won(r.cash)}</span>
                  </div>
                  <div className="mt-1.5 pl-12 text-xs text-slate-400">
                    정산 전 현금 {won(r.startCash)} · 최종 보너스 {won(r.bonuses)} · 주식 매각 {won(r.stockSales)}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex gap-2">
            <Btn variant="ghost" className="flex-1" onClick={onExit}>
              홈으로
            </Btn>
            <Btn className="flex-1" onClick={onRestart}>
              다시 하기
            </Btn>
          </div>
        </Modal>
      )}

      {device !== 'mobile' && tutorialCard}

      <ChatPanel
        open={chatOpen && curtain === null}
        onClose={() => setChatOpen(false)}
        device={device}
        game={{ state, viewer, openHoldings: open }}
      />

      {curtain === null && <EventPopup popup={popup} state={state} viewer={viewer} animate={options.animations} onClose={dismissPopup} />}

      {toast && (
        <div role="status" className="pop-in fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-xl bg-rose-500 px-4 py-2.5 text-sm text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

const TAB_LABEL: Record<Tab, string> = { market: '주식 시장', players: '플레이어', log: '게임 로그' };

function Tabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <div className="grid grid-cols-3 border-b border-ink-700" role="tablist">
      {(['market', 'players', 'log'] as Tab[]).map((t) => (
        <button
          key={t}
          role="tab"
          aria-selected={tab === t}
          onClick={() => setTab(t)}
          className={`h-11 text-sm ${tab === t ? 'border-b-2 border-gold-400 font-semibold text-white' : 'text-slate-400'}`}
        >
          {TAB_LABEL[t]}
        </button>
      ))}
    </div>
  );
}

function Box({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-ink-700 bg-ink-900 p-3 ${className}`}>
      <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-400">{title}</h2>
      {children}
    </section>
  );
}

function TopBar({
  state,
  compact,
  onRules,
  onExit,
  onChat,
}: {
  state: GameState;
  compact: boolean;
  onRules: () => void;
  onExit: () => void;
  onChat: () => void;
}) {
  const acting = actingPlayer(state);
  const name = acting !== null ? state.players[acting].name : '';
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-ink-800 px-3 sm:px-4" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      {!compact && <Logo small />}
      <div className="min-w-0 flex-1 truncate text-sm">
        <span className="text-slate-500">턴 {state.turn}</span>
        <span className="mx-2 text-ink-600">|</span>
        {state.phase === 'over' ? (
          <span className="font-semibold text-gold-300">게임 종료</span>
        ) : (
          <>
            <span className="font-semibold text-white">{name}</span>
            <span className="text-slate-400"> · {PHASE_LABEL[state.phase]}</span>
          </>
        )}
        {!compact && <span className="ml-3 rounded bg-ink-800 px-2 py-0.5 text-xs text-slate-400">{state.rules === 'classic' ? 'Classic' : 'Tycoon'}</span>}
      </div>
      <span className="hidden text-xs text-slate-500 sm:inline">남은 타일 {state.pool.length}</span>
      <button onClick={onChat} className="h-9 rounded-lg bg-sky-500/15 px-3 text-sm font-semibold text-sky-300 hover:bg-sky-500/25" aria-label="AI 도우미 열기">
        {compact ? 'AI' : 'AI 도우미'}
      </button>
      <button onClick={onRules} className="h-9 rounded-lg px-3 text-sm text-slate-300 hover:bg-ink-800">
        룰
      </button>
      <button onClick={onExit} className="h-9 rounded-lg px-3 text-sm text-slate-300 hover:bg-ink-800">
        나가기
      </button>
    </header>
  );
}

function HandBar({
  hand,
  state,
  selected,
  onPick,
  active,
  cash,
  name,
  hint,
}: {
  hint: number | null;
  hand: number[];
  state: GameState;
  selected: number | null;
  onPick: (t: number) => void;
  active: boolean;
  cash: number;
  name: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-ink-700 bg-ink-900 p-2 sm:gap-3 sm:p-2.5">
      <div className="hidden shrink-0 flex-col pl-1 sm:flex">
        <span className="text-[11px] text-slate-500">{name}의 손패</span>
        <span className="text-sm font-semibold tabular-nums text-gold-300">{won(cash)}</span>
      </div>
      <div className="grid flex-1 grid-cols-6 gap-1.5 sm:gap-2" role="listbox" aria-label="내 손패">
        {hand.map((t, i) => {
          const ok = isPlayable(state, t);
          const sel = selected === t;
          return (
            <button
              key={t}
              role="option"
              aria-selected={sel}
              title={`${i + 1}번 · ${describeTile(state, t)}`}
              onClick={() => onPick(t)}
              className={`relative flex h-12 flex-col items-center justify-center rounded-xl border text-base font-bold transition sm:h-14 ${
                sel
                  ? 'scale-[1.04] border-gold-300 bg-gold-400 text-ink-950 shadow-[0_8px_24px_-8px_rgba(234,198,107,.7)]'
                  : ok
                    ? `border-gold-500/50 bg-ink-800 text-gold-300 ${active ? 'hover:border-gold-300' : ''}`
                    : 'border-ink-600 bg-ink-850 text-slate-500 line-through'
              } ${hint === t && !sel ? 'animate-pulse ring-2 ring-gold-300 ring-offset-2 ring-offset-ink-900' : ''}`}
            >
              {tileLabel(t)}
              <span className="absolute left-1 top-0.5 hidden text-[9px] font-normal opacity-50 lg:block">{i + 1}</span>
            </button>
          );
        })}
        {Array.from({ length: Math.max(0, 6 - hand.length) }, (_, i) => (
          <div key={`e${i}`} className="h-12 rounded-xl border border-dashed border-ink-700 sm:h-14" />
        ))}
      </div>
    </div>
  );
}

class BoardBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function TutorialCard({
  index,
  total,
  title,
  body,
  manual,
  final,
  hidden,
  setHidden,
  pc,
  inline,
  onNext,
  onDone,
  onQuit,
}: {
  inline?: boolean;
  index: number;
  total: number;
  title: string;
  body: string;
  manual: boolean;
  final: boolean;
  hidden: boolean;
  setHidden: (v: boolean) => void;
  pc: boolean;
  onNext: () => void;
  onDone: (to: 'setup' | 'home') => void;
  onQuit: () => void;
}) {
  const pos = inline ? '' : pc ? 'fixed bottom-28 left-1/2 -translate-x-1/2' : 'fixed top-16 left-1/2 -translate-x-1/2';
  if (hidden)
    return (
      <button
        onClick={() => setHidden(false)}
        className={`z-30 rounded-full bg-gold-400 px-4 py-2 text-sm font-semibold text-ink-950 shadow-xl ${inline ? 'w-full' : ''} ${pos}`}
      >
        튜토리얼 안내 보기 ({index + 1}/{total})
      </button>
    );
  return (
    <section
      key={index}
      role="dialog"
      aria-label={`튜토리얼 ${index + 1}단계`}
      className={`pop-in z-30 rounded-2xl border border-gold-400/60 bg-ink-900/97 shadow-[0_20px_60px_-15px_rgba(0,0,0,.8)] backdrop-blur ${inline ? 'w-full p-3' : 'w-[min(94vw,460px)] p-4'} ${pos}`}
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="rounded-md bg-gold-400 px-2 py-0.5 text-[11px] font-bold text-ink-950">튜토리얼</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-700">
          <div className="h-full rounded-full bg-gold-400 transition-all" style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
        <span className="text-[11px] tabular-nums text-slate-400">
          {index + 1}/{total}
        </span>
        {!final && (
          <button onClick={() => setHidden(true)} className="h-7 w-7 rounded-md text-slate-400 hover:bg-ink-800" aria-label="안내 접기">
            –
          </button>
        )}
      </div>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      <p className={`mt-1 leading-relaxed text-slate-300 ${inline ? 'text-[13px]' : 'text-sm'}`}>{body}</p>
      <div className={`${inline ? 'mt-2' : 'mt-3'} flex items-center justify-between gap-2`}>
        {final ? (
          <>
            <Btn variant="ghost" onClick={() => onDone('home')}>
              홈으로
            </Btn>
            <Btn onClick={() => onDone('setup')} className="flex-1">
              실제 게임 시작하기
            </Btn>
          </>
        ) : (
          <>
            <button onClick={onQuit} className="text-xs text-slate-500 underline-offset-2 hover:underline">
              튜토리얼 나가기
            </button>
            {manual ? (
              <Btn onClick={onNext} className="px-6">
                다음
              </Btn>
            ) : (
              <span className="text-xs font-semibold text-gold-300">직접 해 보세요 ↓</span>
            )}
          </>
        )}
      </div>
    </section>
  );
}
