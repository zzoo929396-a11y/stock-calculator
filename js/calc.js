// =========================================================
// calc.js — 계산 공식만 모아둔 파일
//
// 이 파일의 함수들은 "숫자를 받아서 숫자를 돌려주기"만 해요.
// 화면(HTML)을 전혀 건드리지 않기 때문에 따로 테스트하기 쉬워요.
// 값을 계산할 수 없는 상황(입력 부족 등)에서는 null을 돌려줘요.
// =========================================================

/**
 * 금액으로 살 때 → 몇 주를 사게 되는지
 * 공식: 매수 수량 = 매수 금액 ÷ 매수 가격
 * 예) $800 ÷ $80 = 10주
 */
function calcBuyQty(amount, price) {
  if (amount <= 0 || price <= 0) return 0; // 0으로 나누기 방지
  return amount / price;
}

/**
 * 수량으로 살 때 → 얼마가 드는지
 * 공식: 매수 금액 = 매수 수량 × 매수 가격
 * 예) 10주 × $80 = $800
 */
function calcBuyAmount(qty, price) {
  if (qty <= 0 || price <= 0) return 0;
  return qty * price;
}

/**
 * 새로운 평균 단가
 * 공식: (기존 수량 × 기존 평단 + 추가 수량 × 추가 가격) ÷ (기존 수량 + 추가 수량)
 *     = 총 매입 금액 ÷ 총 수량
 * 예) (10주 × $100 + 10주 × $80) ÷ 20주 = $1,800 ÷ 20 = $90
 */
function calcNewAverage(holdQty, holdAvg, buyQty, buyPrice) {
  const totalQty = holdQty + buyQty;
  if (totalQty <= 0) return null;
  return (holdQty * holdAvg + buyQty * buyPrice) / totalQty;
}

/**
 * 수익률 (현재 주가 기준)
 * 공식: (현재가 − 평단) ÷ 평단 × 100
 * 예) ($85 − $90) ÷ $90 × 100 = −5.56%
 * 기준이 "평단"이에요. 내가 투자한 돈 대비 몇 % 벌었나/잃었나.
 */
function calcProfitRate(avg, currentPrice) {
  if (avg <= 0 || currentPrice <= 0) return null;
  return ((currentPrice - avg) / avg) * 100;
}

/**
 * 본전까지 필요한 상승률
 * 공식: (평단 − 현재가) ÷ 현재가 × 100
 * 예) ($90 − $85) ÷ $85 × 100 = +5.88%
 * 기준이 "현재가"예요. 지금 가격에서 몇 % 올라야 평단이 되나.
 * 결과가 0 이하이면 이미 본전 이상이라는 뜻이에요.
 */
function calcBreakEvenRate(avg, currentPrice) {
  if (avg <= 0 || currentPrice <= 0) return null;
  return ((avg - currentPrice) / currentPrice) * 100;
}

/**
 * 달러 → 원화 환산
 * 공식: 원화 금액 = 달러 금액 × 환율
 * 예) $90 × 1,350원 = 121,500원
 * 환율이 없거나 잘못됐으면 null (환산할 수 없음)
 * 손실(음수 금액)도 그대로 환산해요. 예) −$100 × 1,350 = −135,000원
 */
function convertToKrw(usd, rate) {
  if (typeof usd !== "number" || !Number.isFinite(usd)) return null;
  if (!(rate > 0)) return null;
  return usd * rate;
}

/**
 * 물타기 시뮬레이션: 위 함수들을 모아서 결과를 한 번에 계산해요.
 * 입력이 부족해서 계산할 수 없으면 null을 돌려줘요.
 */
function simulate({ holdQty, holdAvg, buyQty, buyPrice, currentPrice }) {
  // 수량은 있는데 가격이 없는 "덜 입력된" 상태는 계산하지 않아요
  if (holdQty > 0 && holdAvg <= 0) return null;
  if (buyQty > 0 && buyPrice <= 0) return null;

  const totalQty = holdQty + buyQty;
  if (totalQty <= 0) return null;

  const totalCost = holdQty * holdAvg + buyQty * buyPrice; // 총 매입 금액
  const newAvg = calcNewAverage(holdQty, holdAvg, buyQty, buyPrice);
  const hasPrice = currentPrice > 0;
  const totalValue = hasPrice ? totalQty * currentPrice : null; // 현재 평가 금액

  return {
    buyQty,
    totalQty,
    totalCost,
    newAvg,
    // 평단이 몇 % 바뀌었는지 (기존 보유가 있을 때만)
    avgChangeRate: holdQty > 0 ? ((newAvg - holdAvg) / holdAvg) * 100 : null,
    totalValue,
    profitAmount: hasPrice ? totalValue - totalCost : null, // 평가 손익
    profitRate: calcProfitRate(newAvg, currentPrice),       // 물타기 후 수익률
    profitRateBefore: holdQty > 0 ? calcProfitRate(holdAvg, currentPrice) : null, // 물타기 전 수익률
    breakEvenRate: calcBreakEvenRate(newAvg, currentPrice),
  };
}

/**
 * 여러 추가 매수 시나리오를 한 번에 계산해서 비교해요. (5단계)
 *  base: 지금 보유 현황 { holdQty, holdAvg, currentPrice }
 *  plans: [{ label: "A", buyPrice: 80, buyQty: 10 }, ...]
 * 돌려주는 값: [{ label, buyPrice, buyQty, result, isBest }, ...]
 *  - result: simulate() 결과. 가격이나 수량이 없어서 계산할 수 없으면 null
 *  - isBest: 새 평단이 가장 낮은 시나리오면 true
 *    (계산된 시나리오가 2개 이상이고, 평단이 모두 같지 않을 때만 표시해요)
 */
function compareScenarios({ holdQty, holdAvg, currentPrice }, plans) {
  const results = plans.map((p) => ({
    label: p.label,
    buyPrice: p.buyPrice,
    buyQty: p.buyQty,
    result: p.buyQty > 0 && p.buyPrice > 0
      ? simulate({ holdQty, holdAvg, buyQty: p.buyQty, buyPrice: p.buyPrice, currentPrice })
      : null,
    isBest: false,
  }));

  const valid = results.filter((r) => r.result);
  if (valid.length >= 2) {
    const avgs = valid.map((r) => r.result.newAvg);
    const min = Math.min(...avgs);
    const max = Math.max(...avgs);
    const same = (a, b) => Math.abs(a - b) < 1e-9; // 소수 계산 오차 무시
    if (!same(min, max)) {
      valid.find((r) => same(r.result.newAvg, min)).isBest = true; // 같은 최저가 여럿이면 앞의 것
    }
  }
  return results;
}
