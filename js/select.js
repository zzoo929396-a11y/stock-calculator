// =========================================================
// select.js — 종목 고르기
// 종목 고르기(chooseStock), 입력칸 정리, 추가 매수 계획 저장, 메모
// app.js에서 나눴어요 (7단계 마무리).
// =========================================================

// ---------------------------------------------------------
// 2. 종목 검색 (자동완성)
// ---------------------------------------------------------
/**
 * 종목 고르기: 검색 자동완성에서 고를 때, 즐겨찾기 버튼을 누를 때 똑같이 이 함수를 써요.
 * 검색칸에 티커를 넣고, 선택 표시를 하고, 미국 주식이면 시세를 불러와요.
 */
function chooseStock(stock) {
  $("stockSearch").value = stock.ticker;
  syncFormForStock(stock); // 다른 종목이면 입력칸을 비우고, 저장된 종목이면 보유 현황을 채워요
  setSelectedStock(stock);
  update();
  fetchCurrentPrice({ auto: true });
}

/**
 * 검색칸에 직접 친 글자를 종목으로 정해요 (7-8).
 * 자동완성에서 고르지 않고 칸을 벗어나거나 Enter를 누르면 불려요.
 * 목록에서 고른 것과 똑같이 chooseStock()을 써요. 그래서 입력칸 비우기, 저장된 보유 현황 채우기,
 * 메모, ☆ 버튼, 시세 불러오기가 모두 같은 규칙으로 동작해요.
 * 글자를 칠 때마다가 아니라 "다 쳤을 때" 한 번만 해요. (T, TS, TSL을 칠 때마다 비워지면 안 되니까요)
 */
function commitTypedStock() {
  if (state.selectedStock) return; // 이미 골랐으면 할 일 없음
  const stock = getCurrentStock(); // 목록에 정확히 같은 종목이 있으면 그 종목, 없으면 친 글자 그대로
  if (!stock) return;              // 빈칸
  chooseStock(stock);
}

// 입력칸(현재 주가, 보유 현황, 추가 매수 계획, 시나리오)이 지금 어느 종목의 값인지.
// 아직 종목을 고르기 전이거나 시장을 바꾼 직후면 null
let formTicker = null;

/**
 * 종목을 고를 때 입력칸 맞추기
 *  - 같은 종목을 다시 골랐으면: 고치던 값 그대로
 *  - 다른 종목이면: 숫자 칸을 모두 비워요 (현재 주가, 보유 현황, 추가 매수 계획, 시나리오. 환율은 그대로)
 *    → 이전 종목의 가격이나 계획으로 계산되지 않게
 *  - "내 종목"에 저장된 종목이면: 보유 수량과 평단을 저장된 값으로 채워요
 *  - 종목을 고르기 전에 입력해 둔 값은 그대로 둬요 (formTicker가 null)
 */
function syncFormForStock(stock) {
  if (stock.ticker === formTicker) return;

  if (formTicker !== null) clearNumberInputs(); // 시장을 바꿀 때 쓰는 함수 (7-2)
  const saved = findHolding(state.market, stock.ticker); // storage.js
  if (saved) {
    setNumberInput($("holdQty"), saved.qty, 4);
    setMoney("holdAvg", saved.avg);
    const withPlan = applySavedPlan(saved); // 저장된 추가 매수 계획 + 시나리오 (7-10)
    showToast(`저장된 ${favLabel(state.market, stock)} 보유 현황${withPlan ? "과 추가 매수 계획" : ""}을 불러왔어요`);
  }
  formTicker = stock.ticker;
}

// ---------------------------------------------------------
// 2-3. 추가 매수 계획 저장 (7-10)
// '내 종목으로 저장'을 누르면 보유 현황, 메모와 함께 holding.plan으로 저장해요.
// 저장된 종목을 고르면 계획과 시나리오 B~E를 다시 채워요.
// ---------------------------------------------------------

/** 지금 화면의 계획 (금액은 진짜 값). 정리는 storage.js의 normalizePlan이 해요 */
function readPlanFromForm() {
  return {
    mode: state.buyMode,
    buyPrice: getMoney("buyPrice"),
    buyAmount: getMoney("buyAmount"),
    buyQty: toNumber($("buyQty").value),
    scenarios: readScenarioValues(), // scenario.js
  };
}

/**
 * 저장된 계획을 화면에 채워요. 계획이 있었으면 true
 * 계획이 없는 종목(계획 없이 저장, 7-10 전에 저장)은 아무것도 바꾸지 않아요.
 */
function applySavedPlan(saved) {
  const plan = normalizePlan(saved && saved.plan); // storage.js
  if (!plan) return false;
  setBuyMode(plan.mode);
  setMoney("buyPrice", plan.buyPrice);
  setMoney("buyAmount", plan.buyAmount);
  setNumberInput($("buyQty"), plan.buyQty, 4);
  setScenarioValues(plan.scenarios); // scenario.js: 시나리오 줄을 저장된 대로 다시 만들어요
  update();
  return true;
}

/**
 * 추가 매수·시나리오 페이지의 계획 안내
 *  - 저장된 종목 + 계획이 저장된 것과 다름 → 주황: 저장해야 반영돼요
 *  - 저장된 종목 + 같음 + 계획 있음 → ✓ 저장된 계획
 *  - 저장 안 된 종목 + 계획 있음 → 내 종목으로 저장하면 계획도 저장돼요
 *  - 계획이 비어 있으면 → 안내 없음
 */
function updatePlanHint() {
  const stock = getCurrentStock();
  const saved = stock ? findHolding(state.market, stock.ticker) : null;
  const plan = normalizePlan(readPlanFromForm());
  let text = "";
  let warn = false;
  if (saved && !samePlan(plan, saved.plan)) {
    text = "계획이 바뀌었어요. 내 종목 페이지에서 '내 종목으로 저장'을 눌러야 저장돼요";
    warn = true;
  } else if (saved && plan) {
    text = "✓ 내 종목에 저장된 계획이에요";
  } else if (plan) {
    text = "'내 종목'에 저장하면 이 계획(시나리오 포함)도 함께 저장돼요";
  }
  document.querySelectorAll(".plan-hint").forEach((el) => {
    el.textContent = text;
    el.classList.toggle("warn", warn);
  });
}

function setSelectedStock(stock) {
  state.selectedStock = stock;
  if (stock) $("selectedStock").textContent = `✓ ${stockDisplayName(stock)} (${stock.ticker})`;
  $("selectedRow").hidden = !stock; // ☆ 버튼도 같이 숨겨요
  renderFavorites();
  renderSummary(); // 상단 요약 줄의 종목 이름
  // 종목이 바뀌면 이전 종목의 시세 요청과 안내는 지워요 (다른 종목 시세로 착각하지 않게)
  cancelPendingQuote();
  setPriceHintDefault();

  // 종목을 고를 때 메모 칸 정하기 (7-3)
  //  ① 저장된 메모가 있으면 그 메모로 바꿔요. (빈 메모로 저장해서 기존 메모가 지워지는 일을 막아요)
  //  ② 없으면: 다른 종목에서 불러온 메모는 비우고, 사용자가 직접 쓴 메모는 그대로 둬요.
  //     (메모를 먼저 쓰고 종목을 고르는 경우에 쓴 글이 사라지지 않게)
  if (stock) {
    const saved = findHolding(state.market, stock.ticker); // storage.js
    if (saved && saved.memo) setMemo(saved.memo, true);
    else if (memoFromSaved) setMemo("");
    else updateMemoHint();
  } else {
    updateMemoHint(); // 검색어를 고치는 중: 메모는 그대로 두고 안내만 다시
  }
}

// ---------------------------------------------------------
// 2-1. 메모 (6단계)
// ---------------------------------------------------------

// 메모 칸의 글이 저장된 종목에서 불러온 것인지 (true), 사용자가 직접 쓴 것인지 (false)
// 사용자가 메모 칸에 입력하면 false가 돼요.
let memoFromSaved = false;

/** 메모 칸에 글자를 넣어요. fromSaved: 저장된 종목의 메모를 불러온 거면 true */
function setMemo(text, fromSaved = false) {
  $("holdMemo").value = text;
  memoFromSaved = fromSaved && text !== "";
  updateMemoHint();
}

/**
 * 메모 칸 아래 안내: 글자 수 + 저장 안 된 변경이 있는지
 * 지금 종목이 저장돼 있고, 메모가 저장된 것과 다르면 주황색으로 알려줘요.
 */
function updateMemoHint() {
  const memo = normalizeMemo($("holdMemo").value); // storage.js
  $("memoCount").textContent = `${$("holdMemo").value.length} / ${MEMO_MAX_LENGTH}`;

  const stock = getCurrentStock();
  const saved = stock ? findHolding(state.market, stock.ticker) : null;
  const changed = saved && (saved.memo || "") !== memo;

  const hint = $("memoHint");
  hint.textContent = changed
    ? "메모가 바뀌었어요. '내 종목으로 저장'을 눌러야 반영돼요"
    : "'내 종목으로 저장'을 누르면 함께 저장돼요";
  hint.classList.toggle("unsaved", Boolean(changed));
}

/**
 * 지금 입력된 종목 정보를 돌려줘요.
 * 자동완성에서 골랐으면 그 종목, 아니면 직접 입력한 글자를 사용해요.
 */
function getCurrentStock() {
  if (state.selectedStock) return state.selectedStock;

  const typed = $("stockSearch").value.trim();
  if (typed === "") return null;

  // 직접 입력했더라도 목록에 정확히 같은 게 있으면 그걸 사용
  const exact = STOCKS[state.market].find(
    (s) => s.ticker.toLowerCase() === typed.toLowerCase() || s.name === typed || s.nameKo === typed
  );
  if (exact) return exact;

  // 미국은 티커를 대문자로, 이름도 티커로 (✓ 표시가 "✓ gme (GME)"처럼 보이지 않게)
  const ticker = state.market === "US" ? typed.toUpperCase() : typed;
  return { ticker, name: state.market === "US" ? ticker : typed };
}
