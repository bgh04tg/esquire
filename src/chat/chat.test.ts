import { describe, expect, it } from 'vitest';
import { createGame } from '../engine/engine';
import { offlineCoach, offlineRules } from './offline';
import { gameContext, systemPrompt } from './prompt';
import { DEFAULT_MODEL, handleChat, validate } from './server';

const game = () =>
  createGame(
    [
      { name: '민수', isAI: false, difficulty: 'normal' },
      { name: '알파', isAI: true, difficulty: 'hard' },
    ],
    'classic',
    3,
  );

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe('요청 검사', () => {
  it('잘못된 요청은 거절한다', () => {
    expect(typeof validate(null)).toBe('string');
    expect(typeof validate({ mode: 'x', messages: [] })).toBe('string');
    expect(typeof validate({ mode: 'rules', messages: [{ role: 'user', text: 'a'.repeat(5000) }] })).toBe('string');
    expect(typeof validate({ mode: 'rules', messages: [{ role: 'model', text: 'hi' }] })).toBe('string');
    expect(validate({ mode: 'rules', messages: [{ role: 'user', text: '합병이 뭐야?' }] })).toMatchObject({ mode: 'rules' });
  });
});

describe('Gemini 호출', () => {
  it('키가 없으면 503', async () => {
    const r = await handleChat({ mode: 'rules', messages: [{ role: 'user', text: 'hi' }] }, {});
    expect(r.status).toBe(503);
  });

  it('지시문·키·게임 상황을 담아 보내고 답을 돌려준다', async () => {
    const { f, calls } = fakeFetch(200, { candidates: [{ content: { parts: [{ text: '5C를 놓으세요' }] } }] });
    const r = await handleChat(
      { mode: 'coach', messages: [{ role: 'user', text: '뭘 놓을까?' }], context: '내 손패: 5C' },
      { GEMINI_API_KEY: 'k' },
      f,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: '5C를 놓으세요', model: DEFAULT_MODEL });
    expect(calls[0].url).toContain(`/models/${DEFAULT_MODEL}:generateContent`);
    expect((calls[0].init.headers as Record<string, string>)['x-goog-api-key']).toBe('k');
    const sent = JSON.parse(calls[0].init.body as string);
    expect(sent.systemInstruction.parts[0].text).toContain('전략 코치');
    expect(sent.contents[0].parts[0].text).toContain('내 손패: 5C');
  });

  it('사용량 초과는 429로 안내한다', async () => {
    const { f } = fakeFetch(429, {});
    const r = await handleChat({ mode: 'rules', messages: [{ role: 'user', text: 'hi' }] }, { GEMINI_API_KEY: 'k' }, f);
    expect(r.status).toBe(429);
  });

  it('모델은 환경변수로 바꿀 수 있다', async () => {
    const { f, calls } = fakeFetch(200, { candidates: [{ content: { parts: [{ text: 'ok' }] } }] });
    await handleChat({ mode: 'rules', messages: [{ role: 'user', text: 'hi' }] }, { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-x' }, f);
    expect(calls[0].url).toContain('/models/gemini-x:');
  });
});

describe('게임 상황 요약', () => {
  it('내 손패는 넣고 비공개면 남의 보유량은 뺀다', () => {
    const s = game();
    s.cells[0] = 'sola';
    s.cells[1] = 'sola';
    s.players[1].stocks.sola = 4;
    const open = gameContext(s, 0, true);
    const closed = gameContext(s, 0, false);
    expect(open).toContain('내 손패');
    expect(open).toContain('알파 4');
    expect(closed).not.toContain('알파 4');
    expect(systemPrompt('rules')).toContain('룰 도우미');
  });
});

describe('내장 답변', () => {
  it('자주 묻는 룰에 답한다', () => {
    expect(offlineRules('합병 때 동점이면?')).toContain('나누');
    expect(offlineRules('안전 체인이 뭐야')).toContain('11칸');
  });
  it('내 차례면 내장 AI 추천을 설명한다', () => {
    const s = game();
    const pid = s.current;
    s.players.forEach((p) => (p.isAI = p.id !== pid));
    expect(offlineCoach(s, pid)).toContain('내장 분석 추천');
  });
});
