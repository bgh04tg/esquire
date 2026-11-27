// Vercel Function: POST /api/chat
// Vercel 프로젝트 설정 → Environment Variables에 GEMINI_API_KEY(필수), GEMINI_MODEL(선택)을 넣으면 동작한다.
import { handleChat } from '../src/chat/server.js';

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return handleChat(body, { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL });
}
