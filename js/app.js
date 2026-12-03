// =========================================================
// app.js — 시작 담당: 시장 선택, 이벤트 연결, 처음 화면 준비
// 7단계 마무리에서 기능별 파일로 나눴어요. 이 파일은 index.html에서 맨 마지막에 불러요.
// 다른 js 파일들은 함수를 만들기만 하고, 실제 실행(이벤트 연결, 처음 화면)은 여기서 해요.
// =========================================================

// ---------------------------------------------------------
// 1. 시장 선택 (미국 / 한국)
// ---------------------------------------------------------
function setMarket(market) {
  const changed = market !== state.market; // 같은 시장 버튼을 다시 누른 거면 false
  state.market = market;

  // 버튼 활성화 표시
  document.querySelectorAll("#marketToggle .segment").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.market === market);
  });

  // 시장이 바뀌면 숫자 칸을 모두 비워요. (미국에서 넣은 $100가 한국에서 100원으로 읽히면 안 되니까요)
  const cleared = changed && clearNumberInputs();
  if (changed) formTicker = null; // 입력칸이 비었으니 "어느 종목 것도 아님"
  renderMoneyFields(); // 단위($ ↔ 원) 바꾸기

  // 시세 불러오기 버튼과 $/₩ 전환은 미국 주식일 때만 (한국 주식은 원래 원화라서 필요 없어요)
  // 적용 환율은 설정 페이지에 있어서 항상 보여요 (7-5)
  $("fetchPriceBtn").hidden = market !== "US";
  $("currencyToggle").hidden = market !== "US";
  $("stockSearch").placeholder =
    market === "US" ? "티커 또는 종목명 (예: TSLA, 테슬라)" : "종목명 또는 코드 (예: 삼성전자, 005930)";
  // 시장이 바뀌면 고른 종목과 메모 초기화
  $("stockSearch").value = "";
  setSelectedStock(null);
  setMemo("");
  update();
  if (cleared) showToast("시장을 바꿔서 입력한 숫자를 비웠어요");
}

/**
 * 숫자 입력칸을 모두 비워요. (시장을 바꿀 때)
 * 대상: 금액 칸(현재 주가, 평단, 매수 가격·금액, 시나리오 가격·금액) + 보유 수량, 매수 수량, 시나리오 수량
 * 환율은 시장과 상관없는 값이라 비우지 않아요.
 * 비우기 전에 값이 하나라도 있었으면 true를 돌려줘요. (안내 토스트를 띄울지 정하려고)
 */
function clearNumberInputs() {
  const inputs = new Set([
    ...MONEY_FIELDS.map($),
    $("holdQty"),
    $("buyQty"),
    ...document.querySelectorAll("#scenarioList input"), // 시나리오 수량 칸까지
  ]);
  const hadValue = [...inputs].some((input) => input.value !== "");

  MONEY_FIELDS.forEach((id) => { moneyValues[id] = 0; }); // 진짜 값도 0으로
  inputs.forEach((input) => setNumberInput(input, 0));     // 0이면 빈칸이 돼요
  return hadValue;
}

// ---------------------------------------------------------
// 5. 이벤트 연결 (사용자 행동 → 실행할 함수)
// ---------------------------------------------------------

// 숫자 칸에 쉼표 자동 넣기. ⚠️ 다른 input 이벤트보다 먼저 연결해야 정리된 값(쉼표 포함)을 읽어요
["currentPrice", "fxRate", "holdQty", "holdAvg", "buyPrice", "buyAmount", "buyQty"].forEach((id) => {
  setupCommaInput($(id));
});
document.querySelectorAll("#marketToggle .segment").forEach((btn) => {
  btn.addEventListener("click", () => setMarket(btn.dataset.market));
});

document.querySelectorAll("#buyModeToggle .segment").forEach((btn) => {
  btn.addEventListener("click", () => setBuyMode(btn.dataset.mode));
});

document.querySelectorAll(".currency-toggle .segment").forEach((btn) => {
  btn.addEventListener("click", () => setCurrency(btn.dataset.currency));
});

setupAutocomplete({
  input: $("stockSearch"),
  listEl: $("suggestions"),
  getMarket: () => state.market,
  onSelect: chooseStock, // 종목을 고르면 선택 표시 + 바로 시세 불러오기
  // 내장 목록 밖의 미국 종목도 Finnhub에서 찾아요. 한국 주식이거나 키가 없으면 null(찾지 않음)
  fetchMore: (query) => {
    const apiKey = loadApiKey();
    if (state.market !== "US" || !apiKey) return null;
    return searchUsSymbols(query, apiKey); // api.js
  },
});

// 검색어를 다시 고치면 "선택됨" 표시 해제
$("stockSearch").addEventListener("input", () => setSelectedStock(null));

// 직접 친 티커도 종목 고르기로 처리 (7-8): 검색칸을 벗어나거나, 목록 없이 Enter를 누를 때
// (목록이 열려 있을 때 Enter는 search.js가 먼저 첫 결과를 골라요. 그러면 여기서는 할 일이 없어요)
$("stockSearch").addEventListener("blur", commitTypedStock);
$("stockSearch").addEventListener("keydown", (e) => {
  if (e.key === "Enter") commitTypedStock();
});

// 숫자 입력칸이 바뀔 때마다 즉시 다시 계산 ("계산" 버튼이 필요 없어요)
["holdQty", "buyQty"].forEach((id) => {
  $(id).addEventListener("input", update);
});

// 금액 칸은 먼저 진짜 값(달러)으로 바꿔 기억한 뒤 계산
MONEY_FIELDS.forEach((id) => {
  $(id).addEventListener("input", () => {
    readMoneyField(id);
    update();
  });
});

$("saveHoldingBtn").addEventListener("click", saveCurrentHolding);
$("favToggle").addEventListener("click", toggleCurrentFavorite);
$("addScenarioBtn").addEventListener("click", () => addScenario()); // scenario.js
$("holdMemo").addEventListener("input", () => {
  memoFromSaved = false; // 직접 고친 메모는 "내가 쓴 메모"로 봐요
  updateMemoHint();
});

// 환율을 직접 고치면: 자동 값으로 덮어쓰지 않도록 표시하고 다시 계산
$("fxRate").addEventListener("input", () => {
  state.fxManual = true;
  setFxHint("직접 입력한 환율을 사용해요 · 새로고침을 누르면 최신 환율로 바뀌어요");
  renderMoneyFields(); // 원화로 보는 중이면 입력칸도 새 환율로 (달러 값은 그대로)
  update();
});
$("fxRefreshBtn").addEventListener("click", () => loadExchangeRate(true));

$("fetchPriceBtn").addEventListener("click", () => fetchCurrentPrice());

// 현재 주가를 직접 고치면: 불러오는 중인 시세는 취소하고(내가 쓴 값을 덮어쓰지 않게),
// "불러온 시세" 안내도 더 이상 맞지 않으니 기본 문구로
$("currentPrice").addEventListener("input", () => {
  cancelPendingQuote();
  setPriceHintDefault();
});

// API 키: 저장 버튼 또는 입력칸에서 Enter
$("apiKeySaveBtn").addEventListener("click", saveApiKeyFromInput);
$("apiKey").addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveApiKeyFromInput();
});

// ---------------------------------------------------------
// 6. 처음 화면 준비
// ---------------------------------------------------------
setMarket("US");
setBuyMode("amount");
renderSavedList();
loadExchangeRate();
$("apiKey").value = loadApiKey(); // 저장된 키가 있으면 입력칸에 (●●●로 가려져 보여요)
renderApiKeyStatus();
