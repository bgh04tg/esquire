# 어콰이어 (ACQUIRE)

호텔 체인 주식 보드게임 웹사이트. 기획서를 바탕으로 만든 첫 버전이에요.

## 지금 되는 것
- 튜토리얼: 정해진 보드에서 창립→구매→확장→2대 주주→합병→주식 처리→종료 조건까지 13단계로 직접 해 보기
- 이벤트 팝업: 창립·합병(보너스 내역)·안전 체인·종료 가능 시 애니메이션 팝업 (옵션에서 애니메이션 끄기 가능)
- AI 도우미(Gemini 무료 모델): 룰 질문 + 게임 중 전략 코치. 서버에 연결되지 않으면 내장 FAQ·내장 AI 분석으로 대신 답함
- 이 기기에서 플레이: 자리 2~6개, 사람·AI 자유 조합, AI 난이도 3단계(쉬움·보통·어려움)
- 사람이 2명 이상이면 차례마다 '화면 넘기기' 안내로 손패를 가림
- 룰 선택: Classic / Tycoon (Lloyd's는 준비 중)
- 3D 보드(회전·확대, 건물 클릭으로 체인 정보) + 2D 보기 전환, WebGL이 안 되면 자동 2D
- PC 3단 / 태블릿 2단 / 모바일 1단 레이아웃, PC 단축키(1~6 손패 선택, Enter 놓기)
- 진행 상황 자동 저장 → 홈에서 '이어하기'

## 아직 안 되는 것 (연동 후)
- 온라인 대전(방 만들기·코드 입장) — `src/net/transport.ts`의 `GameTransport`를 구현한
  OnlineTransport(Vercel Functions + Supabase Realtime)로 붙이면 화면 코드는 그대로 쓸 수 있음
- 계정·전적(Supabase Auth·Postgres)

## AI 도우미(Gemini) 설정
1. https://aistudio.google.com 에서 무료 API 키를 발급받는다.
2. `.env.example`을 `.env.local`로 복사하고 `GEMINI_API_KEY`에 키를 넣는다. (git에 올라가지 않음)
3. `npm run dev`로 실행하면 `/api/chat`이 Gemini에 연결된다.
4. Vercel 배포 시에는 프로젝트 설정 → Environment Variables에 `GEMINI_API_KEY`(필수), `GEMINI_MODEL`(선택)을 넣는다. `api/chat.ts`가 서버 함수로 동작한다.
- 키는 서버에만 있고 브라우저로 보내지 않는다. 모델 기본값은 `gemini-3.5-flash-lite`(무료: 분당 15회·하루 500회)이며, `GEMINI_MODEL`로 바꿀 수 있다. 무료 한도는 AI Studio의 비율 제한 화면에서 확인.
- 무료 등급은 대화 내용이 Google 서비스 개선에 쓰일 수 있고 사용량 제한(429)이 있다.

## 안드로이드 앱 (APK)
- `main`에 코드가 올라가면 GitHub Actions(`.github/workflows/android.yml`)가 Capacitor로 APK를 빌드해 Releases의 `android-latest`에 올린다.
- 앱 안에 웹 빌드가 들어 있어 오프라인에서도 플레이할 수 있고, AI 도우미만 Vercel 서버(`https://esquire-opal.vercel.app/api/chat`)를 부른다.
- 직접 빌드: `npm run build && npx cap add android && npx capacitor-assets generate --android && cd android && ./gradlew assembleDebug` (JDK 21, Android SDK 필요)
- 지금은 테스트용 디버그 서명이다. Play 스토어에 올리려면 릴리스 키로 서명한 AAB가 필요하다.

## 실행
```bash
npm install
npm run dev          # 개발 서버
npm test             # 룰 엔진 테스트 (AI끼리 300판 시뮬레이션 포함)
npm run build        # Vercel 배포용 정적 빌드 → dist/
npm run build:single # 파일 하나짜리 빌드 → dist-single/index.html
```

## 구조
- `src/engine/` 룰 엔진(순수 TypeScript, 서버에서도 그대로 사용 가능)과 AI
- `src/net/` 게임 진행 통로 (지금은 LocalTransport)
- `src/ui/` 화면 (React + Tailwind + React Three Fiber)

## 참고
- 게임 이름은 어콰이어(ACQUIRE). 체인 이름(솔라·미라·노바·오로라·베가·크라운·오닉스)과 아트는 자체 제작. "Acquire"는 Hasbro의 상표이므로 공개·상업 운영 전 권리 확인 필요.
- Tycoon 2대 주주 보너스(주가×약 7)는 추정치 — 실물 정보 카드로 확인 필요.
