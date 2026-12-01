// =========================================================
// scenario.js — 여러 추가 매수 시나리오 비교 (5단계)
//
// 위 "추가 매수 계획"을 시나리오 A로 보고, 여기서 B~E를 더 만들어 나란히 비교해요.
// 계산은 calc.js의 compareScenarios()가 하고, 이 파일은 화면만 다뤄요.
//
// ⚠️ app.js의 도우미($, getMoney, MONEY_FIELDS, update 등)를 사용해요.
//    이 파일이 app.js보다 먼저 불려도 괜찮아요. 도우미는 함수 안에서만 쓰고,
//    함수는 실제로 실행될 때(버튼을 누를 때 등) 이름을 찾는데, 그때는 app.js도 이미 불려 있어요.
// =========================================================

const SCENARIO_LABELS = ["B", "C", "D", "E"]; // 최대 4개 (A는 위 계획)
let scenarios = [];   // 추가된 시나리오 [{ id }]. 값은 입력칸(금액은 moneyValues)에 있어요
let scenarioSeq = 0;  // 시나리오마다 다른 번호를 붙이려고 세는 숫자

/** 시나리오 입력칸의 id. field: "Price"(매수 가격), "Amount"(매수 금액), "Qty"(매수 수량) */
function scenarioFieldId(sc, field) {
  return `sc${sc.id}${field}`;
}

// ---------------------------------------------------------
// 시나리오 추가 / 삭제
// ---------------------------------------------------------

/**
 * 시나리오 한 줄 추가. 추가한 시나리오를 돌려줘요 (꽉 찼으면 null)
 * focus: 새 줄의 가격 칸으로 커서 옮기기. 저장된 계획을 불러올 때는 false
 *        (휴대폰에서 키보드가 갑자기 올라오지 않게)
 */
function addScenario({ focus = true } = {}) {
  if (scenarios.length >= SCENARIO_LABELS.length) return null;

  const sc = { id: ++scenarioSeq };
  scenarios.push(sc);

  // 가격, 금액 칸을 "금액 칸"으로 등록 → 달러/원화 전환과 진짜 값(달러) 기억이 자동으로 적용돼요
  ["Price", "Amount"].forEach((f) => {
    const id = scenarioFieldId(sc, f);
    MONEY_FIELDS.push(id);
    moneyValues[id] = 0;
  });

  $("scenarioList").appendChild(createScenarioRow(sc));
  renderMoneyFields();     // 새 줄의 단위($/원) 맞추기
  updateScenarioModes();   // 금액으로/수량으로 입력에 맞게 칸 보이기
  relabelScenarios();
  if (focus) $(scenarioFieldId(sc, "Price")).focus();
  update();
  return sc;
}

/** 시나리오 값 읽기 (저장용). 금액은 진짜 값(미국 = 달러) */
function readScenarioValues() {
  return scenarios.map((sc) => ({
    price: getMoney(scenarioFieldId(sc, "Price")),
    amount: getMoney(scenarioFieldId(sc, "Amount")),
    qty: toNumber($(scenarioFieldId(sc, "Qty")).value),
  }));
}

/** 시나리오를 모두 지우고 list대로 다시 만들어요 (저장된 계획 불러오기, 7-10) */
function setScenarioValues(list) {
  [...scenarios].forEach(removeScenario);
  list.slice(0, SCENARIO_LABELS.length).forEach((v) => {
    const sc = addScenario({ focus: false });
    setMoney(scenarioFieldId(sc, "Price"), v.price);
    setMoney(scenarioFieldId(sc, "Amount"), v.amount);
    setNumberInput($(scenarioFieldId(sc, "Qty")), v.qty, 4);
  });
  update();
}

function removeScenario(sc) {
  scenarios = scenarios.filter((s) => s !== sc);
  ["Price", "Amount"].forEach((f) => {
    const id = scenarioFieldId(sc, f);
    MONEY_FIELDS.splice(MONEY_FIELDS.indexOf(id), 1);
    delete moneyValues[id];
  });
  $(`sc${sc.id}`).remove();
  relabelScenarios(); // 가운데 것을 지우면 뒤의 라벨이 당겨져요 (C → B)
  update();
}

/** 시나리오 한 줄 만들기: [라벨] [매수 가격] [매수 금액 또는 수량] [×] */
function createScenarioRow(sc) {
  const li = document.createElement("li");
  li.className = "scenario-row";
  li.id = `sc${sc.id}`;

  const P = scenarioFieldId(sc, "Price");
  const A = scenarioFieldId(sc, "Amount");
  const Q = scenarioFieldId(sc, "Qty");
  // 여기 들어가는 글자는 모두 코드가 정한 것이라 innerHTML을 써도 안전해요
  li.innerHTML = `
    <span class="scenario-label"></span>
    <div class="scenario-inputs">
      <div class="scenario-field">
        <label class="field-label" for="${P}">매수 가격</label>
        <div class="input-wrap input-sm">
          <input type="text" id="${P}" placeholder="0" inputmode="decimal" autocomplete="off">
          <span class="unit unit-money"></span>
        </div>
      </div>
      <div class="scenario-field" data-mode="amount">
        <label class="field-label" for="${A}">매수 금액</label>
        <div class="input-wrap input-sm">
          <input type="text" id="${A}" placeholder="0" inputmode="decimal" autocomplete="off">
          <span class="unit unit-money"></span>
        </div>
      </div>
      <div class="scenario-field" data-mode="qty">
        <label class="field-label" for="${Q}">매수 수량</label>
        <div class="input-wrap input-sm">
          <input type="text" id="${Q}" placeholder="0" inputmode="decimal" autocomplete="off">
          <span class="unit">주</span>
        </div>
      </div>
    </div>
    <button type="button" class="saved-delete scenario-delete" aria-label="시나리오 삭제">×</button>`;

  // 이벤트 연결: 쉼표 먼저, 그다음 값 읽기 + 다시 계산
  [P, A, Q].forEach((id) => setupCommaInput(li.querySelector("#" + id)));
  [P, A].forEach((id) => {
    li.querySelector("#" + id).addEventListener("input", () => {
      readMoneyField(id);
      update();
    });
  });
  li.querySelector("#" + Q).addEventListener("input", update);
  li.querySelector(".scenario-delete").addEventListener("click", () => removeScenario(sc));

  return li;
}

/** 라벨(B, C, D, E) 다시 붙이기 + 추가 버튼과 안내 문구 상태 */
function relabelScenarios() {
  scenarios.forEach((sc, i) => {
    $(`sc${sc.id}`).querySelector(".scenario-label").textContent = SCENARIO_LABELS[i];
  });
  const full = scenarios.length >= SCENARIO_LABELS.length;
  $("addScenarioBtn").disabled = full;
  $("addScenarioBtn").textContent = full ? "시나리오는 최대 4개까지예요" : "+ 시나리오 추가";
  $("scenarioEmpty").hidden = scenarios.length > 0;
}

/** "금액으로 / 수량으로 입력" 선택에 맞게 시나리오의 금액 칸 또는 수량 칸을 보여줘요 */
function updateScenarioModes() {
  document.querySelectorAll(".scenario-field[data-mode]").forEach((el) => {
    el.hidden = el.dataset.mode !== state.buyMode;
  });
}

// ---------------------------------------------------------
// 비교 결과 그리기
// ---------------------------------------------------------

/** 비교할 계획 목록: A(위 계획) + 추가한 시나리오들 */
function getScenarioPlans() {
  const plans = [{ label: "A", buyPrice: getMoney("buyPrice"), buyQty: getBuyQty() }];
  scenarios.forEach((sc, i) => {
    const price = getMoney(scenarioFieldId(sc, "Price"));
    const qty = state.buyMode === "amount"
      ? calcBuyQty(getMoney(scenarioFieldId(sc, "Amount")), price)
      : toNumber($(scenarioFieldId(sc, "Qty")).value);
    plans.push({ label: SCENARIO_LABELS[i], buyPrice: price, buyQty: qty });
  });
  return plans;
}

/** 비교 카드 안의 "이름 · 값" 한 줄 */
function compareLine(name, value, tone = "") {
  const row = document.createElement("p");
  row.className = "compare-line";
  const n = document.createElement("span");
  n.textContent = name;
  const v = document.createElement("strong");
  v.textContent = value;
  if (tone) v.classList.add(tone);
  row.append(n, v);
  return row;
}

/** 본전까지 필요한 상승률 글자: +5.88% / 본전 도달 / — */
function breakEvenText(rate) {
  if (rate === null) return "—";
  return rate >= 0.005 ? formatPercent(rate) : "본전 도달";
}

/**
 * 비교 카드 하나 만들기
 *  title: "A", "B" … 또는 "추가 매수 안 함"
 *  opts: { sub, isBest, isBase, buyText, avg, avgChange, breakEven, profitRate, cost, missing }
 */
function createCompareCard(title, opts) {
  const card = document.createElement("div");
  card.className = "compare-item" + (opts.isBest ? " best" : "") + (opts.isBase ? " base" : "");

  const head = document.createElement("div");
  head.className = "compare-head";
  const t = document.createElement("span");
  t.className = "compare-title";
  t.textContent = title;
  head.appendChild(t);
  if (opts.sub) {
    const s = document.createElement("span");
    s.className = "compare-sub";
    s.textContent = opts.sub;
    head.appendChild(s);
  }
  if (opts.isBest) {
    const b = document.createElement("span");
    b.className = "compare-badge";
    b.textContent = "평단 최저";
    head.appendChild(b);
  }
  card.appendChild(head);

  if (opts.missing) {
    const m = document.createElement("p");
    m.className = "compare-missing";
    m.textContent = opts.missing;
    card.appendChild(m);
    return card;
  }

  if (opts.buyText) {
    const buy = document.createElement("p");
    buy.className = "compare-buy";
    buy.textContent = opts.buyText;
    card.appendChild(buy);
  }

  const avg = document.createElement("p");
  avg.className = "compare-avg";
  avg.textContent = displayMoney(opts.avg);
  card.appendChild(avg);

  if (opts.avgChange !== null && opts.avgChange !== undefined) {
    card.appendChild(compareLine("평단 변화", formatPercent(opts.avgChange)));
  }
  card.appendChild(compareLine("본전까지", breakEvenText(opts.breakEven)));
  card.appendChild(compareLine("수익률",
    opts.profitRate === null ? "—" : formatPercent(opts.profitRate), toneClass(opts.profitRate)));
  if (opts.cost) card.appendChild(compareLine("추가 투입", displayMoney(opts.cost)));

  return card;
}

/** 시나리오 비교 카드들을 다시 그려요. update()에서 불러요 */
function renderComparison() {
  const grid = $("compareGrid");
  grid.innerHTML = "";
  $("compareEmpty").hidden = scenarios.length > 0;
  if (scenarios.length === 0) return;

  const holdQty = toNumber($("holdQty").value);
  const holdAvg = getMoney("holdAvg");
  const currentPrice = getMoney("currentPrice");

  // 기준 카드: 추가로 사지 않으면 (지금 그대로)
  if (holdQty > 0 && holdAvg > 0) {
    grid.appendChild(createCompareCard("추가 매수 안 함", {
      isBase: true,
      sub: "지금 그대로",
      avg: holdAvg,
      breakEven: calcBreakEvenRate(holdAvg, currentPrice),
      profitRate: calcProfitRate(holdAvg, currentPrice),
    }));
  }

  const missingText = state.buyMode === "amount" ? "매수 가격과 금액을 입력해 주세요" : "매수 가격과 수량을 입력해 주세요";

  compareScenarios({ holdQty, holdAvg, currentPrice }, getScenarioPlans()).forEach((c) => {
    const sub = c.label === "A" ? "위 계획" : "";
    if (!c.result) {
      grid.appendChild(createCompareCard(c.label, { sub, missing: missingText }));
      return;
    }
    const cost = calcBuyAmount(c.buyQty, c.buyPrice);
    grid.appendChild(createCompareCard(c.label, {
      sub,
      isBest: c.isBest,
      buyText: `${displayMoney(c.buyPrice)}에 ${formatQty(c.buyQty)}주`,
      avg: c.result.newAvg,
      avgChange: c.result.avgChangeRate,
      breakEven: c.result.breakEvenRate,
      profitRate: c.result.profitRate,
      cost,
    }));
  });
}
