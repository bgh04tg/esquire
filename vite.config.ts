import { defineConfig, loadEnv, type Plugin } from 'vite';
import { handleChat } from './src/chat/server';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` → 일반 정적 빌드 (Vercel 배포용)
// `npm run build:single` → 모든 코드를 index.html 하나에 담은 빌드 (미리보기 공유용)
// 로컬 개발 서버(npm run dev)에서도 /api/chat이 동작하도록 연결 (배포 때는 api/chat.ts가 같은 일을 함)
function devChatApi(env: Record<string, string>): Plugin {
  return {
    name: 'dev-chat-api',
    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let raw = '';
        for await (const chunk of req) raw += chunk;
        let body: unknown = null;
        try {
          body = JSON.parse(raw);
        } catch {
          /* 잘못된 JSON */
        }
        const out = await handleChat(body, { GEMINI_API_KEY: env.GEMINI_API_KEY, GEMINI_MODEL: env.GEMINI_MODEL });
        res.statusCode = out.status;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(await out.text());
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), devChatApi(loadEnv(mode, process.cwd(), '')), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 2000 },
  test: { environment: 'node' },
}));
