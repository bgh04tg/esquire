// 챗봇에 주는 지시문과 게임 상황 요약. 서버(api/chat.ts)와 화면이 함께 쓴다.
import { CHAINS, CHAIN_BY_ID, CHAIN_IDS, PRICE_BRACKETS, SAFE_SIZE, TIER_LABEL, stockPrice, tileLabel, won } from '../engine/constants.js';
import { GameState, actingPlayer, bonusAmounts, canDeclareEnd, chainSizes, describeTile, isPlayable } from '../engine/engine.js';

export type ChatMode = 'rules' | 'coach';

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface ChatRequest {
  mode: ChatMode;
  messages: ChatMessage[];
  /** 전략 코치용 게임 상황 (화면이 만들어 보냄) */
  context?: string;
}

export const LIMITS = { messages: 16, chars: 1500, context: 6000 };

const priceTable = () =>
  PRICE_BRACKETS.map((b) => `${b.label}칸: 저가 ${won(stockPrice('sola', b.size))} / 중가 ${won(stockPrice('nova', b.size))} / 고가 ${won(stockPrice('crown', b.size))}`).join('\n');

export const RULES_TEXT = `# 에스콰이어 룰 (Acquire 방식의 호텔 체인 주식 게임)
- 목표: 게임이 끝났을 때 현금이 가장 많은 사람이 이긴다.
- 구성: 12×9 보드(1A~12I, 108칸), 타일 108개, 체인 7개, 체인당 주식 25장, 시작 자금 $6,000, 손패 6장. 2~6명(사람·AI 섞기 가능).
- 체인: ${CHAINS.map((c) => `${c.name}(${TIER_LABEL[c.tier]})`).join(', ')}.
- 턴: ① 손패 타일 1장을 같은 좌표에 놓기 ② 보드에 있는 체인 주식을 최대 3장 사기(선택) ③ 타일 1장 보충.
- 연결은 상하좌우만, 대각선은 연결이 아니다.
- 창립: 체인에 속하지 않은 건물 2개 이상이 이어지면 새 체인. 놓은 사람이 체인을 고르고 주식 1장을 무료로 받는다(은행에 없으면 그 가치만큼 현금). 7개 체인이 모두 보드에 있으면 8번째를 만드는 타일은 놓을 수 없다(버리지 않고 기다림).
- 확장: 체인에 붙이면 커지고, 붙어 있던 단독 건물도 함께 흡수된다. 주가는 크기에 따라 오르고 내리지 않는다.
- 안전 체인: 11칸 이상. 흡수되지 않는다. 안전 체인 둘을 잇는 타일은 영구히 놓을 수 없어 턴 끝에 버리고 새로 뽑는다.
- 합병: 타일이 두 체인 이상을 이으면 큰 체인이 작은 체인을 흡수(같으면 놓은 사람이 고름). 합병 타일은 크기 비교에 넣지 않는다. 셋 이상이면 큰 것부터 차례로 처리.
- 합병 보너스: 흡수되는 체인 기준. Classic = 1대 주주 주가×10, 2대 주주 주가×5. 1대가 동점이면 1·2대 보너스를 합쳐 나누고 2대는 없음. 2대가 동점이면 2대 보너스를 나눔. 주주가 혼자면 둘 다 받음. 나눌 때 $100 단위 올림.
- Tycoon 모드: 1대 ×10, 2대 약 ×7(추정치), 3대 ×5. 주주가 혼자면 1대+3대, 1대 동점이면 1·2대 합쳐 나누고 다음 사람이 3대, 2대 동점이면 2·3대 합쳐 나눔.
- 주식 처리: 합병을 일으킨 사람부터 시계 방향으로, 흡수된 체인 주식을 보유(다시 창립되길 기다림) / 매도(합병 전 크기 기준 주가) / 교환(2장 → 살아남은 체인 1장, 은행 재고가 있을 때) 중에서 나눠 처리.
- 종료: 어떤 체인이 41칸 이상이거나 보드의 모든 체인이 안전하면 자기 차례에 종료 선언 가능(의무 아님). 모든 체인 보너스 지급 후 주식을 현재 가격에 팔고 현금 순위. 보드에 없는 체인 주식은 0원. 아무도 타일을 놓을 수 없으면 자동 종료.
- 주식은 플레이어끼리 거래할 수 없고, 은행에 파는 건 합병 때와 게임 끝뿐이다.
- Lloyd's 룰은 이 사이트에서 아직 준비 중이다.
# 주가표
${priceTable()}`;

export function systemPrompt(mode: ChatMode): string {
  const common = `너는 보드게임 웹사이트 '에스콰이어'의 AI 도우미다. 항상 한국어로, 친절하고 짧게(보통 3~6문장) 답한다. 아래 룰만 근거로 답하고, 룰에 없는 내용은 모른다고 말한다. 원작 게임의 상표명이나 다른 판본 규칙을 지어내지 않는다. 게임과 상관없는 질문에는 에스콰이어 도우미라서 게임 질문만 도와줄 수 있다고 정중히 말한다.\n\n${RULES_TEXT}`;
  if (mode === 'rules') return `${common}\n\n# 역할: 룰 도우미\n플레이어의 룰 질문에 예시를 곁들여 답한다.`;
  return `${common}\n\n# 역할: 전략 코치\n사용자 메시지 앞에 '현재 게임 상황'이 주어진다. 이 플레이어 입장에서 지금 할 수 있는 선택지를 비교하고, 추천 1개와 이유를 구체적인 숫자(주가, 보너스, 주주 순위)로 설명한다. 공개되지 않은 정보(남의 손패, 비공개 보유량)는 추측하지 않는다. 확실한 정답처럼 말하지 말고 판단 근거를 보여 준다.`;
}

/** 전략 코치에게 보낼 현재 상황 요약 (이 플레이어가 볼 수 있는 정보만) */
export function gameContext(state: GameState, viewer: number, openHoldings: boolean): string {
  const sizes = chainSizes(state);
  const me = state.players[viewer];
  const acting = actingPlayer(state);
  const lines: string[] = [];
  lines.push(`룰: ${state.rules === 'classic' ? 'Classic' : 'Tycoon'} · 턴 ${state.turn} · 남은 타일 ${state.pool.length}장`);
  lines.push(`지금 차례: ${acting !== null ? state.players[acting].name : '없음'} · 단계: ${state.phase}${acting === viewer ? ' (내 차례)' : ''}`);
  lines.push(`나: ${me.name} · 현금 ${won(me.cash)}`);
  lines.push('체인 현황:');
  for (const c of CHAIN_IDS) {
    const info = CHAIN_BY_ID[c];
    if (sizes[c] === 0) {
      lines.push(`- ${info.name}(${TIER_LABEL[info.tier]}): 미창립 · 내 주식 ${me.stocks[c]}`);
      continue;
    }
    const b = bonusAmounts(state.rules, c, sizes[c]);
    const holders = openHoldings
      ? state.players
          .filter((p) => p.stocks[c] > 0)
          .sort((a, b2) => b2.stocks[c] - a.stocks[c])
          .map((p) => `${p.name} ${p.stocks[c]}`)
          .join(', ') || '없음'
      : `(비공개) 내 ${me.stocks[c]}장`;
    lines.push(
      `- ${info.name}(${TIER_LABEL[info.tier]}): ${sizes[c]}칸${sizes[c] >= SAFE_SIZE ? ' 안전' : ''} · 주가 ${won(stockPrice(c, sizes[c]))} · 은행 ${state.bank[c]}장 · 1대 보너스 ${won(b.primary)} / 2대 ${won(b.secondary)} · 주주: ${holders}`,
    );
  }
  lines.push('내 손패:');
  for (const t of me.hand) lines.push(`- ${tileLabel(t)}: ${describeTile(state, t)}${isPlayable(state, t) ? '' : ' (지금 못 놓음)'}`);
  lines.push('다른 플레이어 현금: ' + state.players.filter((p) => p.id !== viewer).map((p) => `${p.name} ${won(p.cash)}`).join(', '));
  if (state.merger && state.phase === 'dispose') {
    const d = state.merger.defuncts[state.merger.index];
    lines.push(`진행 중인 합병: ${CHAIN_BY_ID[d.chain].name}(${d.size}칸)이 ${CHAIN_BY_ID[state.merger.survivor!].name}에 흡수됨`);
  }
  if (canDeclareEnd(state)) lines.push('종료 선언 가능 상태');
  lines.push('최근 기록: ' + state.log.slice(-6).map((l) => l.text).join(' / '));
  return lines.join('\n').slice(0, LIMITS.context);
}
