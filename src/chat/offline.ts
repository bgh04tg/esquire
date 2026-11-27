// AI 서버에 연결할 수 없을 때(미리보기 주소, 키 미설정 등) 쓰는 내장 답변
import { chooseAIAction } from '../engine/ai';
import { CHAIN_BY_ID, ChainId, josa, stockPrice, tileLabel, won } from '../engine/constants';
import { GameState, actingPlayer, chainSizes, clone, describeTile } from '../engine/engine';

const FAQ: { keys: string[]; answer: string }[] = [
  {
    keys: ['동점', '같으면', '공동'],
    answer:
      '합병 보너스에서 1대 주주가 동점이면 1대·2대 보너스를 합쳐 똑같이 나누고, 2대 보너스는 따로 없어요. 2대 주주끼리 동점이면 2대 보너스를 나눠요. 나눌 때는 $100 단위로 올림해요. 체인 크기가 같아서 합병될 때는 타일을 놓은 사람이 살아남을 체인을 골라요.',
  },
  {
    keys: ['안전', '11'],
    answer: '11칸 이상인 체인은 안전 체인이에요. 다른 체인에 흡수되지 않고, 안전 체인 둘을 잇는 타일은 영구히 놓을 수 없어서 턴 끝에 버리고 새로 뽑아요.',
  },
  {
    keys: ['종료', '끝나', '끝내', '41'],
    answer:
      '어떤 체인이 41칸 이상이거나, 보드의 모든 체인이 11칸 이상(안전)이면 자기 차례의 주식 사기 단계에서 종료를 선언할 수 있어요. 그러면 모든 체인의 보너스를 주고 주식을 현재 가격에 판 뒤 현금 순위를 매겨요.',
  },
  {
    keys: ['교환', '매도', '보유', '처리'],
    answer:
      '흡수된 체인의 주식은 세 가지로 나눠 처리해요. 매도는 합병 전 크기 기준 주가로 은행에 팔기, 교환은 2장을 살아남은 체인 1장으로 바꾸기(은행 재고가 있을 때), 보유는 그 체인이 나중에 다시 창립되길 기다리기예요.',
  },
  {
    keys: ['보너스', '주주'],
    answer:
      '합병 때 흡수되는 체인의 1대 주주는 주가×10, 2대 주주는 주가×5를 받아요(Classic). Tycoon 모드는 3대 주주까지 받아요. 게임이 끝날 때도 보드에 남은 모든 체인에 대해 보너스를 줘요.',
  },
  {
    keys: ['합병'],
    answer:
      '타일 하나가 두 체인 이상을 이으면 합병이에요. 큰 체인이 작은 체인을 흡수하고(크기가 같으면 놓은 사람이 선택), 흡수되는 체인의 주주에게 보너스를 준 뒤 그 주식을 매도·교환·보유 중에서 처리해요.',
  },
  {
    keys: ['창립', '새 체인', '만들'],
    answer:
      '체인에 속하지 않은 건물 2개 이상이 상하좌우로 이어지면 새 체인이 창립돼요. 놓은 사람이 체인을 고르고 주식 1장을 무료로 받아요. 7개 체인이 모두 보드에 있으면 새 체인을 만드는 타일은 놓을 수 없어요.',
  },
  {
    keys: ['주가', '가격', '얼마'],
    answer:
      '주가는 체인 크기와 등급으로 정해져요. 저가(솔라·미라) 2칸 $200부터 41칸 이상 $1,000까지, 중가(노바·오로라·베가)는 +$100, 고가(크라운·오닉스)는 +$200이에요. 화면의 ‘룰’에서 전체 주가표를 볼 수 있어요.',
  },
  {
    keys: ['몇 장', '3장', '사기', '구매'],
    answer: '주식은 타일을 놓은 뒤 한 턴에 최대 3장까지 살 수 있어요. 보드에 있는 체인만 살 수 있고, 플레이어끼리 거래는 안 돼요.',
  },
  {
    keys: ['못 놓', '놓을 수 없', '회색', '줄'],
    answer:
      '타일을 못 놓는 경우는 두 가지예요. 안전 체인 둘을 잇는 타일(영구, 턴 끝에 새로 뽑음)과, 7개 체인이 다 있는데 새 체인을 만드는 타일(체인이 하나 사라질 때까지 기다림)이에요.',
  },
];

export function offlineRules(question: string): string {
  const q = question.replace(/\s+/g, ' ');
  const hit = FAQ.find((f) => f.keys.some((k) => q.includes(k)));
  return (
    hit?.answer ??
    '지금은 AI 서버에 연결되지 않아 자주 묻는 질문만 답할 수 있어요. ‘합병’, ‘동점’, ‘안전 체인’, ‘종료’, ‘교환’, ‘주가’ 같은 단어로 물어봐 주세요. 전체 룰은 화면 위 ‘룰’ 버튼에 있어요.'
  );
}

/** 내장 AI(어려움)의 판단을 설명하는 코치 답변 */
export function offlineCoach(state: GameState, viewer: number): string {
  if (actingPlayer(state) !== viewer) return '지금은 내 차례가 아니에요. 내 차례가 오면 다시 물어봐 주세요. 그동안 다른 사람이 어떤 체인 주식을 모으는지 지켜보세요.';
  const s = clone(state);
  s.players[viewer].difficulty = 'hard';
  const a = chooseAIAction(s, () => 0.5);
  const sizes = chainSizes(state);
  const nm = (c: ChainId) => CHAIN_BY_ID[c].name;
  switch (a.type) {
    case 'place':
      return `내장 분석 추천: ${josa(tileLabel(a.tile), '을를')} 놓아 보세요 → ${describeTile(state, a.tile)}. 내 주식 가치와 앞으로 받을 수 있는 주주 보너스를 가장 크게 만드는 자리예요.`;
    case 'found':
      return `내장 분석 추천: ${nm(a.chain)}로 창립해 보세요. ${state.players[viewer].stocks[a.chain] ? '예전에 갖고 있던 주식이 다시 살아나요.' : '같은 크기라도 주가가 높은 등급이에요.'}`;
    case 'survivor':
      return `내장 분석 추천: ${josa(nm(a.chain), '을를')} 살리세요. 내가 더 많이 가진 체인을 남기면 주식 가치가 유지돼요.`;
    case 'dispose':
      return `내장 분석 추천: 매도 ${a.sell}장${a.trade ? `, 교환 ${a.trade}장` : ''}. 살아남은 체인 1장의 가치가 매도 2장보다 크면 교환이, 아니면 매도가 유리해요.`;
    case 'buy': {
      if (a.endGame) return '내장 분석 추천: 지금 종료를 선언하세요. 현재 정산하면 내가 1등으로 예상돼요.';
      const parts = Object.entries(a.purchases).filter(([, n]) => n);
      if (!parts.length) return '내장 분석 추천: 이번 턴은 사지 않고 현금을 아끼는 게 좋아 보여요.';
      return `내장 분석 추천: ${parts
        .map(([c, n]) => `${nm(c as ChainId)} ${n}장(${won(stockPrice(c as ChainId, sizes[c as ChainId]))})`)
        .join(', ')}. 1·2대 주주 자리를 잡거나 지키는 데 효과가 큰 체인이에요.`;
    }
  }
}
