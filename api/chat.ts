// Vercel Function: POST /api/chat
// Vercel 프로젝트 설정 → Environment Variables에 GEMINI_API_KEY(필수), GEMINI_MODEL(선택)을 넣으면 동작한다.
import { handleChat } from '../src/chat/server.js';

// 안드로이드 앱(Capacitor)은 https://localhost 출처에서 부르므로 그 출처만 허용한다
const APP_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost'];

function cors(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') ?? '';
  if (!APP_ORIGINS.includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: cors(request) });
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const res = await handleChat(body, { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL });
  for (const [k, v] of Object.entries(cors(request))) res.headers.set(k, v);
  return res;
}
