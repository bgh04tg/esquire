// 서버 쪽 챗봇 처리: 요청 검사 → Gemini 호출 → 답변.
// API 키는 서버 환경변수(GEMINI_API_KEY)에만 두고 브라우저로 보내지 않는다.
import { ChatRequest, LIMITS, systemPrompt } from './prompt.js';

// 무료 등급 한도가 가장 넉넉한 텍스트 모델 (2026-11 AI Studio 기준 분당 15회, 하루 500회)
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export interface ChatEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

type Fetch = typeof fetch;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

export function validate(body: unknown): ChatRequest | string {
  if (!body || typeof body !== 'object') return '요청 형식이 올바르지 않아요';
  const b = body as Partial<ChatRequest>;
  if (b.mode !== 'rules' && b.mode !== 'coach') return '모드가 올바르지 않아요';
  if (!Array.isArray(b.messages) || b.messages.length === 0) return '메시지가 없어요';
  if (b.messages.length > LIMITS.messages * 2) return '대화가 너무 길어요. 새 대화를 시작해 주세요';
  for (const m of b.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'model') || typeof m.text !== 'string') return '메시지 형식이 올바르지 않아요';
    if (m.text.length > LIMITS.chars) return `메시지는 ${LIMITS.chars}자까지 보낼 수 있어요`;
  }
  if (b.messages[b.messages.length - 1].role !== 'user') return '마지막 메시지는 질문이어야 해요';
  if (b.context !== undefined && (typeof b.context !== 'string' || b.context.length > LIMITS.context)) return '게임 상황 정보가 너무 길어요';
  return { mode: b.mode, messages: b.messages.slice(-LIMITS.messages), context: b.context };
}

export async function handleChat(body: unknown, env: ChatEnv, fetchImpl: Fetch = fetch): Promise<Response> {
  const req = validate(body);
  if (typeof req === 'string') return json(400, { error: req });
  if (!env.GEMINI_API_KEY) return json(503, { error: 'AI 도우미가 아직 설정되지 않았어요 (GEMINI_API_KEY 없음)' });

  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
  const contents = req.messages.map((m, i) => {
    const last = i === req.messages.length - 1;
    const text = last && req.mode === 'coach' && req.context ? `[현재 게임 상황]\n${req.context}\n\n[질문]\n${m.text}` : m.text;
    return { role: m.role, parts: [{ text }] };
  });

  let res: Response;
  try {
    res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt(req.mode) }] },
        contents,
        generationConfig: { temperature: req.mode === 'rules' ? 0.3 : 0.5, maxOutputTokens: 1024 },
      }),
    });
  } catch {
    return json(502, { error: 'AI 서버에 연결하지 못했어요' });
  }
  if (res.status === 429) return json(429, { error: '무료 사용량을 잠시 넘었어요. 1분쯤 뒤에 다시 물어봐 주세요' });
  if (!res.ok) return json(502, { error: `AI 응답 오류 (${res.status})` });
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
  if (!text) return json(502, { error: '답변을 만들지 못했어요. 질문을 바꿔 다시 시도해 주세요' });
  return json(200, { text, model });
}
