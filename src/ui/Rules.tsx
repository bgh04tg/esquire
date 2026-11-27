import { CHAINS, PRICE_BRACKETS, TIER_LABEL, stockPrice, won } from '../engine/constants';
import { ChainChip, Modal } from './common';

export function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tiers = [0, 1, 2].map((t) => CHAINS.filter((c) => c.tier === t));
  return (
    <Modal open={open} onClose={onClose} title="게임 방법" wide>
      <div className="space-y-6 text-sm leading-relaxed text-slate-300">
        <Sec title="목표">
          게임이 끝났을 때 <b className="text-gold-300">현금이 가장 많은 사람</b>이 이깁니다. 타일을 놓아 호텔 체인을 만들고 키우세요. 커질
          체인의 주식을 사 두었다가 합병 때 보너스와 매도로 돈을 법니다.
        </Sec>
        <Sec title="한 턴">
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              <b>타일 놓기</b> — 손패 6장 중 1장을 보드의 같은 좌표에 놓습니다.
            </li>
            <li>
              <b>주식 사기(선택)</b> — 보드에 있는 체인 주식을 최대 3장까지 삽니다.
            </li>
            <li>
              <b>타일 보충</b> — 자동으로 1장을 뽑아 6장을 맞춥니다.
            </li>
          </ol>
        </Sec>
        <Sec title="창립과 확장">
          상하좌우로 붙은 건물 2개 이상이 생기면 새 체인이 창립됩니다(대각선은 연결 아님). 창립한 사람은 체인을 고르고 주식 1장을 무료로
          받습니다. 체인에 붙이면 체인이 커지고 주가도 오릅니다. <b>11칸 이상</b>인 체인은 안전 체인이라 흡수되지 않습니다.
        </Sec>
        <Sec title="합병">
          타일이 두 체인 이상을 이으면 큰 체인이 작은 체인을 흡수합니다(같으면 놓은 사람이 고름). 흡수되는 체인의 주주는 보너스를 받고,
          그 주식을 <b>보유 · 매도 · 2:1 교환</b> 중에서 처리합니다. 안전 체인 둘을 잇는 타일은 놓을 수 없어 턴 끝에 새로 뽑습니다.
        </Sec>
        <Sec title="보너스">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Classic</b>: 1대 주주 주가×10, 2대 주주 주가×5. 1대가 동점이면 둘을 합쳐 나눕니다.
            </li>
            <li>
              <b>Tycoon</b>: 1대 ×10, 2대 약 ×7, 3대 ×5. <span className="text-slate-500">(2대 금액은 추정치예요. 실물 정보 카드로 확인이 필요해요.)</span>
            </li>
          </ul>
        </Sec>
        <Sec title="게임 종료">
          어떤 체인이 <b>41칸 이상</b>이거나, 보드의 <b>모든 체인이 안전</b>하면 자기 차례에 종료를 선언할 수 있습니다. 모든 체인의 보너스를
          지급하고 주식을 현재 가격에 판 뒤 현금 순위를 매깁니다.
        </Sec>
        <Sec title="주가표">
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[420px] text-center text-xs">
              <thead>
                <tr className="text-slate-400">
                  <th className="p-2 text-left">크기</th>
                  {tiers.map((cs, t) => (
                    <th key={t} className="p-2">
                      <div className="mb-1">{TIER_LABEL[t]}</div>
                      <div className="flex justify-center gap-1">
                        {cs.map((c) => (
                          <ChainChip key={c.id} chain={c.id} size="sm" />
                        ))}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PRICE_BRACKETS.map((b) => (
                  <tr key={b.label} className="border-t border-ink-800">
                    <td className="p-2 text-left text-slate-400">{b.label}칸</td>
                    {tiers.map((cs, t) => (
                      <td key={t} className="p-2 tabular-nums">
                        {won(stockPrice(cs[0].id, b.size))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Sec>
      </div>
    </Modal>
  );
}

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 font-semibold text-white">{title}</h3>
      <div>{children}</div>
    </section>
  );
}
