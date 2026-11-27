// 게임 진행 통로.
// 지금은 이 기기 안에서만 도는 LocalTransport 하나뿐이다.
// 나중에 Vercel + Supabase를 연동할 때 같은 인터페이스로 OnlineTransport를 만들면
// 화면 코드는 그대로 두고 온라인 대전을 붙일 수 있다.
//   - send(): 서버(Vercel Function)로 행동 전송 → 서버가 룰 엔진으로 판정
//   - subscribe(): Supabase Realtime 채널로 새 상태 수신

import { Action, GameState, applyAction } from '../engine/engine';

export interface GameTransport {
  getState(): GameState;
  send(playerId: number, action: Action): void;
  subscribe(fn: (state: GameState) => void): () => void;
}

export class LocalTransport implements GameTransport {
  private state: GameState;
  private listeners = new Set<(s: GameState) => void>();

  constructor(initial: GameState) {
    this.state = initial;
  }

  getState() {
    return this.state;
  }

  send(playerId: number, action: Action) {
    // 규칙 위반이면 RuleError가 그대로 올라간다
    this.state = applyAction(this.state, playerId, action);
    for (const fn of this.listeners) fn(this.state);
  }

  subscribe(fn: (s: GameState) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
