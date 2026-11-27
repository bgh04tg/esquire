// AI 도우미 (Gemini): 룰 질문 + 게임 중 전략 코치
// 서버(/api/chat)에 닿지 않으면 내장 답변(자주 묻는 룰, 내장 AI 분석)으로 대신한다.
import { useEffect, useRef, useState } from 'react';
import { offlineCoach, offlineRules } from '../chat/offline';
import { ChatMessage, ChatMode, LIMITS, gameContext } from '../chat/prompt';
import type { GameState } from '../engine/engine';
import type { Device } from './settings';

// 웹에서는 같은 사이트의 /api/chat, 안드로이드 앱에서는 빌드 때 지정한 Vercel 주소를 부른다
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

interface Shown extends ChatMessage {
  source?: 'ai' | 'offline' | 'error';
}

const SUGGEST: Record<ChatMode, string[]> = {
  rules: ['합병 때 1대 주주가 동점이면?', '안전 체인이 뭐야?', '게임은 언제 끝나?', '교환은 어떻게 해?'],
  coach: ['지금 어떤 타일을 놓을까?', '이번 턴에 뭘 사면 좋을까?', '합병된 주식 어떻게 처리할까?', '지금 종료 선언해도 될까?'],
};

const GREETING: Record<ChatMode, string> = {
  rules: '안녕하세요! 에스콰이어 룰이 궁금하면 뭐든 물어보세요.',
  coach: '지금 보드와 내 손패·주식을 보고 다음 수를 같이 고민해 드릴게요. (남의 손패나 비공개 정보는 보지 않아요)',
};

export function ChatPanel({
  open,
  onClose,
  device,
  game,
}: {
  open: boolean;
  onClose: () => void;
  device: Device;
  game?: { state: GameState; viewer: number; openHoldings: boolean } | null;
}) {
  const coachable = !!game && !game.state.players[game.viewer]?.isAI && game.state.phase !== 'over';
  const [mode, setMode] = useState<ChatMode>('rules');
  const [threads, setThreads] = useState<Record<ChatMode, Shown[]>>({ rules: [], coach: [] });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const msgs = threads[mode];

  useEffect(() => {
    if (!coachable && mode === 'coach') setMode('rules');
  }, [coachable, mode]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs.length, busy]);
  useEffect(() => {
    if (open && device !== 'mobile') inputRef.current?.focus();
  }, [open, mode, device]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);

  if (!open) return null;

  const ask = async (text: string) => {
    const q = text.trim().slice(0, LIMITS.chars);
    if (!q || busy) return;
    const m = mode;
    const history: Shown[] = [...threads[m], { role: 'user', text: q }];
    setThreads((t) => ({ ...t, [m]: history }));
    setInput('');
    setBusy(true);
    const payload = {
      mode: m,
      messages: history.filter((x) => x.source !== 'error').map(({ role, text: tx }) => ({ role, text: tx })),
      context: m === 'coach' && game ? gameContext(game.state, game.viewer, game.openHoldings) : undefined,
    };
    let reply: Shown;
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      window.clearTimeout(timer);
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (res.ok && data.text) reply = { role: 'model', text: data.text, source: 'ai' };
      else if (res.status === 429 || res.status === 400) reply = { role: 'model', text: data.error ?? '잠시 후 다시 시도해 주세요', source: 'error' };
      else throw new Error(data.error ?? String(res.status));
    } catch {
      // 서버가 없거나(미리보기·키 미설정) 연결 실패 → 내장 답변
      const text = m === 'coach' && game ? offlineCoach(game.state, game.viewer) : offlineRules(q);
      reply = { role: 'model', text, source: 'offline' };
    }
    setThreads((t) => ({ ...t, [m]: [...t[m], reply] }));
    setBusy(false);
  };

  const shell =
    device === 'mobile'
      ? 'fixed inset-x-0 bottom-0 h-[82vh] rounded-t-3xl sheet-up'
      : 'fixed bottom-3 right-3 top-[3.75rem] w-[390px] rounded-2xl pop-in';

  return (
    <>
      {device === 'mobile' && <div className="fixed inset-0 z-[55] bg-black/50" onClick={onClose} />}
      <aside role="dialog" aria-label="AI 도우미" className={`${shell} safe-bottom z-[56] flex flex-col border border-ink-700 bg-ink-900 shadow-2xl`}>
        <header className="flex items-center gap-2 border-b border-ink-700 px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-500 text-sm font-bold text-white" aria-hidden>
            AI
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-white">AI 도우미</h2>
            <p className="text-[11px] text-slate-500">Gemini 무료 모델</p>
          </div>
          {msgs.length > 0 && (
            <button onClick={() => setThreads((t) => ({ ...t, [mode]: [] }))} className="h-8 rounded-lg px-2 text-xs text-slate-400 hover:bg-ink-800">
              새 대화
            </button>
          )}
          <button onClick={onClose} className="h-8 w-8 rounded-lg text-xl text-slate-400 hover:bg-ink-800" aria-label="닫기">
            ×
          </button>
        </header>

        <div className="grid grid-cols-2 gap-1 border-b border-ink-700 p-2" role="tablist">
          {(['rules', 'coach'] as ChatMode[]).map((md) => (
            <button
              key={md}
              role="tab"
              aria-selected={mode === md}
              disabled={md === 'coach' && !coachable}
              onClick={() => setMode(md)}
              title={md === 'coach' && !coachable ? '게임 중에 내가 플레이할 때 쓸 수 있어요' : undefined}
              className={`h-9 rounded-lg text-sm ${mode === md ? 'bg-ink-700 font-semibold text-white' : 'text-slate-400 hover:bg-ink-800'} disabled:opacity-40`}
            >
              {md === 'rules' ? '룰 질문' : '전략 코치'}
            </button>
          ))}
        </div>

        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 scroll-thin" aria-live="polite">
          <Bubble role="model" text={GREETING[mode]} />
          {msgs.map((m, i) => (
            <Bubble key={i} {...m} />
          ))}
          {busy && (
            <div className="flex gap-1 pl-1" aria-label="답변 작성 중">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-sky-400" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          )}
          {msgs.length === 0 && !busy && (
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGEST[mode].map((s) => (
                <button key={s} onClick={() => ask(s)} className="rounded-full border border-ink-600 px-3 py-1.5 text-xs text-slate-300 hover:border-sky-400 hover:text-white">
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        <form
          className="border-t border-ink-700 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              rows={1}
              maxLength={LIMITS.chars}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  ask(input);
                }
              }}
              placeholder={mode === 'rules' ? '룰을 물어보세요' : '다음 수를 물어보세요'}
              aria-label="질문 입력"
              className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-ink-600 bg-ink-950 px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="h-11 shrink-0 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-white hover:bg-sky-400 disabled:opacity-40"
            >
              보내기
            </button>
          </div>
          <p className="mt-2 text-[10px] leading-snug text-slate-500">
            AI 답변은 틀릴 수 있어요. 무료 모델은 대화 내용이 Google 서비스 개선에 쓰일 수 있으니 개인정보는 적지 마세요.
          </p>
        </form>
      </aside>
    </>
  );
}

function Bubble({ role, text, source }: Shown) {
  const mine = role === 'user';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`pop-in max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
          mine
            ? 'rounded-br-md bg-sky-500 text-white'
            : source === 'error'
              ? 'rounded-bl-md border border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'rounded-bl-md bg-ink-800 text-slate-200'
        }`}
      >
        {renderText(text)}
        {source === 'offline' && <div className="mt-1.5 text-[10px] text-slate-500">AI 서버 미연결 · 내장 답변</div>}
      </div>
    </div>
  );
}

/** **굵게** 와 줄바꿈만 처리하는 가벼운 표시 */
function renderText(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <b key={i} className="text-white">
        {part.slice(2, -2)}
      </b>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}
