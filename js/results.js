// =========================================================
// results.js — 계산 결과 보여주기
// 추가 매수 방식, 결과 카드, 추가 매수 미리보기, 상단 요약 줄, update()
// 계산 공식은 calc.js에 있어요. app.js에서 나눴어요 (7단계 마무리).
// =========================================================

// ---------------------------------------------------------
// 3. 추가 매수 방식 (금액으로 / 수량으로)
// ---------------------------------------------------------
function setBuyMode(mode) {
  state.buyMode = mode;

  document.querySelectorAll("#buyModeToggle .segment").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });

  // 해당 입력칸만 보여주기
  $("buyAmountField").hidden = mode !== "amount";
  $("buyQtyField").hidden = mode !== "qty";
  updateScenarioModes(); // scenario.js: 시나리오들도 같은 방식으로

  update();
}

/** 현재 선택된 방식에 따라 추가 매수 수량을 구해요 */
function getBuyQty() {
  const price = getMoney("buyPrice");
  if (state.buyMode === "amount") return calcBuyQty(getMoney("buyAmount"), price);
  return toNumber($("buyQty").value);
}

/** 추가 매수 안내 문구 (금액 ↔ 수량 환산) */
function updateBuyHint() {
  const price = getMoney("buyPrice");
  const hint = $("buyHint");

  if (price <= 0) {
    hint.textContent = "추가 매수 예정 가격을 입력하면 계산돼요";
    return;
  }

  // 원화로 볼 때는 실제로 거래되는 달러 금액도 괄호로 함께 보여줘요
  const usdNote = (usd) => (showInKrw() ? ` (${formatMoney(usd)})` : "");

  if (state.buyMode === "amount") {
    const qty = calcBuyQty(getMoney("buyAmount"), price);
    hint.innerHTML = `→ 약 <strong>${formatQty(qty)}주</strong>를 추가로 매수해요${usdNote(getMoney("buyAmount"))}`;
  } else {
    const amount = calcBuyAmount(toNumber($("buyQty").value), price);
    hint.innerHTML = `→ 매수 금액 <strong>${displayMoney(amount)}</strong>${usdNote(amount)}`;
  }
}

// ---------------------------------------------------------
// 3-1. 계산 결과 표시
// ---------------------------------------------------------

/** 결과 칸 하나에 글자와 색(이익/손실)을 넣어요 */
function setResult(id, text, tone = "") {
  const el = $(id);
  el.textContent = text;
  el.classList.remove("profit", "loss");
  if (tone) el.classList.add(tone);
}

function renderResults() {
  const holdQty = toNumber($("holdQty").value);
  const holdAvg = getMoney("holdAvg");
  const currentPrice = getMoney("currentPrice");

  const r = simulate({
    holdQty,
    holdAvg,
    buyQty: getBuyQty(),
    buyPrice: getMoney("buyPrice"),
    currentPrice,
  });

  // 홈의 "이렇게 시작해요" 안내는 아직 계산할 수 없을 때만 (7-5)
  $("homeGuide").hidden = Boolean(r);
  renderBuyPreview(r);

  // 계산할 수 없으면 모두 "—"로
  if (!r) {
    setResult("newAvg", "—");
    $("newAvgSub").textContent = "보유 현황과 추가 매수 계획을 입력해 주세요";
    setResult("breakEven", "—");
    $("breakEvenSub").textContent = "현재 주가 기준으로 계산해요";
    ["profitRate", "profitRateBefore", "profitAmount", "addQty", "totalQty", "totalCost", "totalValue"]
      .forEach((id) => setResult(id, "—"));
    return;
  }

  // ① 새로운 평단
  setResult("newAvg", displayMoney(r.newAvg));
  if (r.avgChangeRate === null) {
    $("newAvgSub").textContent = "새로 매수하는 경우의 평단이에요";
  } else if (r.buyQty === 0) {
    $("newAvgSub").textContent = `기존 평단 ${displayMoney(holdAvg)} · 추가 매수를 입력해 보세요`;
  } else {
    const dir = r.avgChangeRate < 0 ? "낮아졌어요" : "높아졌어요";
    $("newAvgSub").textContent =
      `기존 평단 ${displayMoney(holdAvg)}보다 ${Math.abs(r.avgChangeRate).toFixed(2)}% ${dir}`;
  }

  // ② 본전까지 필요한 상승률
  if (r.breakEvenRate === null) {
    setResult("breakEven", "—");
    $("breakEvenSub").textContent = "현재 주가를 입력해 주세요";
  } else if (r.breakEvenRate >= 0.005) {
    setResult("breakEven", formatPercent(r.breakEvenRate));
    $("breakEvenSub").textContent = `현재가 ${displayMoney(currentPrice)} → 본전 ${displayMoney(r.newAvg)}`;
  } else {
    setResult("breakEven", "본전 도달 🎉");
    $("breakEvenSub").textContent = toneClass(r.profitRate)
      ? `현재가가 평단보다 ${formatPercent(r.profitRate)} 높아요`
      : "현재가가 평단과 같아요";
  }

  // ③ 상세 결과
  if (r.profitRate === null) {
    setResult("profitRate", "—");
    setResult("profitRateBefore", "—");
    setResult("profitAmount", "—");
    setResult("totalValue", "—");
  } else {
    setResult("profitRate", formatPercent(r.profitRate), toneClass(r.profitRate));
    setResult("profitRateBefore",
      r.profitRateBefore === null ? "—" : formatPercent(r.profitRateBefore), toneClass(r.profitRateBefore));
    setResult("profitAmount", formatSignedMoney(r.profitAmount), moneyToneClass(r.profitAmount));
    setResult("totalValue", displayMoney(r.totalValue));
  }
  setResult("addQty", `${formatQty(r.buyQty)}주`);
  setResult("totalQty", `${formatQty(r.totalQty)}주`);
  setResult("totalCost", displayMoney(r.totalCost));
}

/**
 * '추가 매수' 페이지의 결과 미리보기 한 줄 (7-5)
 * 예) → 새 평단 $90.00 · 본전까지 +5.88%
 */
function renderBuyPreview(r) {
  const el = $("buyPreview");
  if (!r) {
    el.textContent = "보유 현황(내 종목)과 추가 매수 계획을 입력하면 결과가 나와요";
    return;
  }
  if (r.buyQty === 0) {
    // 보유 현황만 있고 계획이 아직 없으면, "새 평단 = 지금 평단"이라 헷갈리니까 입력 안내를
    el.textContent = `살 가격과 금액을 입력하면 새 평단이 나와요 (지금 평단 ${displayMoney(r.newAvg)})`;
    return;
  }
  let breakEven = "—";
  if (r.breakEvenRate !== null) breakEven = r.breakEvenRate >= 0.005 ? formatPercent(r.breakEvenRate) : "본전 도달 🎉";
  el.textContent = `→ 새 평단 ${displayMoney(r.newAvg)} · 본전까지 ${breakEven}`;
}

// ---------------------------------------------------------
// 3-1-1. 상단 요약 줄 (7-5): 모든 페이지 맨 위에서 지금 종목과 보유 현황을 보여줘요
// 예) 🇺🇸 TSLA · Tesla        현재가 $250.00 · 10주 · 평단 $100.00
// ---------------------------------------------------------
function renderSummary() {
  const stock = getCurrentStock();
  const flag = state.market === "US" ? "🇺🇸" : "🇰🇷";

  if (!stock) {
    $("summaryStock").textContent = `${flag} 종목을 골라 주세요`;
  } else if (state.market === "US") {
    // 미국: 티커 + 이름 (이름이 티커와 같으면 한 번만)
    const name = stock.nameKo || stock.name;
    $("summaryStock").textContent = name && name !== stock.ticker
      ? `${flag} ${stock.ticker} · ${name}` : `${flag} ${stock.ticker}`;
  } else {
    // 한국: 종목명이 더 알아보기 쉬워요
    $("summaryStock").textContent = `${flag} ${stock.name}`;
  }

  // 입력된 값만 이어 붙여요
  const parts = [];
  const price = getMoney("currentPrice");
  const qty = toNumber($("holdQty").value);
  const avg = getMoney("holdAvg");
  if (price > 0) parts.push(`현재가 ${displayMoney(price)}`);
  if (qty > 0) parts.push(`${formatQty(qty)}주`);
  if (avg > 0) parts.push(`평단 ${displayMoney(avg)}`);
  $("summaryMeta").textContent = parts.length ? parts.join(" · ") : "눌러서 종목과 보유 현황 입력하기";
}

/** 입력이 바뀔 때마다 실행: 안내 문구 + 결과를 모두 새로 그려요 */
function update() {
  renderSummary();
  updateCurrencyNote();
  updateBuyHint();
  renderResults();
  renderComparison(); // scenario.js: 시나리오 비교 카드
  updatePlanHint();   // 계획 저장 상태 (7-10)
}
