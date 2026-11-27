import type { CapacitorConfig } from '@capacitor/cli';

// 안드로이드 앱 설정. 웹 빌드(dist)를 앱 안에 담아 오프라인에서도 플레이할 수 있다.
// AI 도우미만 인터넷으로 Vercel 서버(/api/chat)를 부른다. (빌드 때 VITE_API_BASE로 주소 지정)
const config: CapacitorConfig = {
  appId: 'com.bgh04tg.esquire',
  appName: '에스콰이어',
  webDir: 'dist',
  backgroundColor: '#070b16',
  android: { backgroundColor: '#070b16' },
};

export default config;
