// =========================================================
// app.js — 화면과 기능을 연결하는 "연결 담당"
// 계산 공식은 calc.js에 있고, 여기서는 입력을 읽고 결과를 보여주기만 해요.
// =========================================================

// 현재 앱 상태를 한 곳에 모아둬요
const state = {
  market: "US",        // "US" 또는 "KR"
  buyMode: "amount",   // "amount"(금액으로) 또는 "qty"(수량으로)
  selectedStock: null, // 자동완성에서 고른 종목
  fxManual: false,     // 사용자가 환율을 직접 고쳤는지 (true면 자동 값으로 덮어쓰지 않아요)
  currency: "USD",     // 미국 주식 금액(입력칸 + 결과)을 보여줄 통화: "USD"(달러) 또는 "KRW"(원화)
};

// document.getElementById를 짧게 쓰기 위한 도우미
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------
// 숫자 도우미
// ---------------------------------------------------------

/** 입력칸 글자 → 숫자. 쉼표는 무시해요. 비어있거나 잘못된 값(음수 포함)이면 0 */
function toNumber(value) {
  const n = parseNumberText(value); // numinput.js: "1,080,000" → 1080000
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** 퍼센트 표시: +5.88% / -5.56% / 0.00% */
function formatPercent(n) {
  const rounded = Math.round(n * 100) / 100; // 소수점 둘째 자리 반올림
  if (rounded === 0) return "0.00%";         // -0.00% 방지
  return (rounded > 0 ? "+" : "") + rounded.toFixed(2) + "%";
}

/** 화면 글자가 0인지: "$0.00", "0원"처럼 1~9 숫자가 하나도 없으면 0이에요 */
function isZeroText(text) {
  return !/[1-9]/.test(text);
}

/**
 * 부호 붙은 결과 금액: +$12.00 / -$100.00 / -135,000원
 * 반올림해서 0이 되는 아주 작은 금액(−$0.003)은 부호 없이 $0.00이에요.
 */
function formatSignedMoney(n) {
  const text = displayMoney(Math.abs(n));
  if (isZeroText(text)) return text;
  return (n > 0 ? "+" : "-") + text;
}

/** 결과 금액의 색: 화면에 보이는 금액 기준이에요 (−$0.003은 색 없음, 원화로 -4원이면 파랑) */
function moneyToneClass(n) {
  if (n === null || isZeroText(displayMoney(Math.abs(n)))) return "";
  return n > 0 ? "profit" : "loss";
}

/** 금액을 원화로 보여줘야 하는지: 미국 주식 + "원화" 선택 + 환율이 있을 때 */
function showInKrw() {
  return state.market === "US" && state.currency === "KRW" && getFxRate() > 0;
}

/**
 * 결과용 금액 표시. 계산은 항상 달러로 하고, "원화"를 고르면 환율을 곱해서 원화로 보여줘요.
 * 예) $90 → (원화, 환율 1,350) → 121,500원
 */
function displayMoney(n) {
  if (showInKrw()) return formatMoney(convertToKrw(n, getFxRate()), "KR");
  return formatMoney(n);
}

/** 이익이면 빨강, 손실이면 파랑 클래스 */
function toneClass(n) {
  if (n === null || Math.abs(n) < 0.005) return "";
  return n > 0 ? "profit" : "loss";
}

/** 금액 표시: 미국 $1,234.56 / 한국 1,234원 */
function formatMoney(n, market = state.market) {
  if (market === "US") {
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return Math.round(n).toLocaleString("ko-KR") + "원";
}

/** 수량 표시: 소수점 주식을 위해 최대 4자리까지 */
function formatQty(n) {
  return n.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
}

// ---------------------------------------------------------
// 토스트 알림 (화면 아래에 잠깐 떴다 사라지는 메시지)
// ---------------------------------------------------------
let toastTimer;
function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2000);
}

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
// 1-1. 적용 환율 (USD → KRW)
// ---------------------------------------------------------

/** 시각 표시: 11월 25일 오전 09:02 */
function formatDateTime(ms) {
  return new Date(ms).toLocaleString("ko-KR", {
    month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

/** 환율 칸 아래 안내 문구. warn = true면 주황색으로 */
function setFxHint(text, warn = false) {
  $("fxHint").textContent = text;
  $("fxHint").classList.toggle("warn", warn);
}

/** 지금 적용 중인 환율 (입력칸 값). 없으면 0 */
function getFxRate() {
  return toNumber($("fxRate").value);
}

/** 환율 값을 입력칸에 넣어요 (소수점 둘째 자리까지, 쉼표 포함: 1,343.04) */
function fillFxRate(rate) {
  setNumberInput($("fxRate"), rate, 2);
}

/**
 * 인터넷에서 환율을 불러와 입력칸에 넣어요.
 * 순서: ① API에서 불러오기 → ② 실패하면 마지막 저장본 → ③ 그것도 없으면 직접 입력 안내
 * force = true는 새로고침 버튼을 누른 경우예요. 직접 입력한 값이 있어도 최신 환율로 바꿔요.
 */
async function loadExchangeRate(force = false) {
  if (force) state.fxManual = false;
  const btn = $("fxRefreshBtn");
  btn.disabled = true;
  setFxHint("환율을 불러오는 중이에요…");

  try {
    const fx = await fetchUsdKrwRate(); // api.js. 불러올 때까지 기다려요 (await)
    if (!state.fxManual) {
      fillFxRate(fx.rate);
      setFxHint(`${formatDateTime(fx.updatedAt)} 기준 · ${fx.source} (하루 1번 갱신돼요)`);
    }
  } catch {
    const cached = loadFxCache();
    if (state.fxManual) {
      setFxHint("직접 입력한 환율을 사용해요");
    } else if (cached) {
      fillFxRate(cached.rate);
      setFxHint(`최신 환율을 못 불러와서 저장된 환율(${formatDateTime(cached.updatedAt)} 기준)을 사용해요`, true);
    } else {
      setFxHint("환율을 불러오지 못했어요. 직접 입력해 주세요", true);
    }
  } finally {
    btn.disabled = false; // 성공하든 실패하든 버튼은 다시 누를 수 있게
    renderMoneyFields(); // 환율이 바뀌었으니 원화로 보던 입력칸도 새 환율로
    update();
  }
}

// ---------------------------------------------------------
// 1-1-2. 금액 입력칸 (달러 ↔ 원화)
//
// 금액 입력칸 4개는 화면에 보이는 글자와 별개로 "진짜 값"을 따로 기억해요.
//   진짜 값의 단위: 미국 주식 = 달러, 한국 주식 = 원
// - 원화로 볼 때: 화면에는 진짜 값 × 환율을 보여줘요.
// - 원화로 입력하면: 입력값 ÷ 환율을 진짜 값으로 기억해요.
// 이렇게 하면 달러 → 원화 → 달러로 여러 번 바꿔도 반올림 오차가 쌓이지 않아요.
// 계산은 항상 진짜 값(달러)으로 해요.
// ---------------------------------------------------------
// 시나리오를 추가하면 scenario.js가 시나리오의 가격·금액 칸을 여기에 더 넣어요 (지우면 빼요)
const MONEY_FIELDS = ["currentPrice", "holdAvg", "buyPrice", "buyAmount"];
const moneyValues = { currentPrice: 0, holdAvg: 0, buyPrice: 0, buyAmount: 0 };

/** 금액 칸의 진짜 값 (미국 = 달러, 한국 = 원) */
function getMoney(id) {
  return moneyValues[id];
}

/** 사용자가 입력한 글자를 읽어서 진짜 값으로 기억해요 */
function readMoneyField(id) {
  const n = toNumber($(id).value);
  moneyValues[id] = showInKrw() ? n / getFxRate() : n;
}

/** 진짜 값을 지금 통화로 바꿔서 입력칸에 보여줘요. 원화는 정수, 달러는 소수점 4자리까지 (쉼표 포함) */
function renderMoneyField(id) {
  const v = moneyValues[id];
  if (showInKrw()) {
    setNumberInput($(id), Math.round(convertToKrw(v, getFxRate())), 0); // 1,080,000
  } else {
    setNumberInput($(id), v, 4); // 1,234.5678 (0이면 빈칸)
  }
}

/** 코드에서 금액 칸에 값을 넣을 때 (시세 불러오기, 내 종목 불러오기). value는 진짜 값 */
function setMoney(id, value) {
  moneyValues[id] = value > 0 ? value : 0;
  renderMoneyField(id);
}

/**
 * 금액 칸 전체와 단위($/원)를 지금 통화로 다시 그려요.
 * 통화, 시장, 환율이 바뀔 때 불러요.
 * 사용자가 지금 입력 중인 칸은 건드리지 않아요. ("12."을 쓰는 중에 "12"로 바뀌면 곤란하니까요)
 */
function renderMoneyFields() {
  const unit = state.market === "US" && !showInKrw() ? "$" : "원";
  document.querySelectorAll(".unit-money").forEach((el) => {
    el.textContent = unit;
  });
  MONEY_FIELDS.forEach((id) => {
    if (document.activeElement !== $(id)) renderMoneyField(id);
  });
  renderSavedList(); // 내 종목 목록의 평단도 지금 통화·환율로 (7-9)
}

// ---------------------------------------------------------
// 1-2. 미국 주식 시세 불러오기 (Finnhub)
// ---------------------------------------------------------

/** 현재 주가 칸 아래 안내 문구. warn = true면 주황색으로 */
function setPriceHint(text, warn = false) {
  $("priceHint").textContent = text;
  $("priceHint").classList.toggle("warn", warn);
}

/** 기본 안내 문구 (시세를 불러오기 전) */
function setPriceHintDefault() {
  if (state.market === "KR") return setPriceHint("한국 주식은 현재 주가를 직접 입력해 주세요");
  setPriceHint(loadApiKey()
    ? "종목을 고르면 시세가 자동으로 채워져요. 직접 입력해도 돼요"
    : "설정에 Finnhub API 키를 넣으면 종목을 고를 때 시세가 자동으로 채워져요");
}

/**
 * 불러온 시세를 안내 문구로 보여줘요.
 * 예) TSLA 현재가 · 전일 대비 +1.23% · 11월 26일 오전 06:00 기준
 * 변화율은 이익/손실 색(빨강/파랑)을 입혀요.
 */
function showQuoteHint(ticker, quote) {
  const hint = $("priceHint");
  hint.classList.remove("warn");
  hint.textContent = `${ticker} 현재가 · `;

  if (quote.changePercent !== null) {
    const change = document.createElement("span");
    change.className = toneClass(quote.changePercent);
    change.textContent = `전일 대비 ${formatPercent(quote.changePercent)}`;
    hint.append(change, " · ");
  }
  hint.append(`${formatDateTime(quote.updatedAt)} 기준`);
}

/** 에러 코드 → 사용자에게 보여줄 안내 문구 */
const QUOTE_ERROR_MESSAGES = {
  BAD_KEY: "API 키가 올바르지 않아요. 설정에서 키를 확인해 주세요",
  RATE_LIMIT: "요청이 너무 많아요. 1분쯤 뒤에 다시 시도해 주세요",
  NOT_FOUND: "시세를 찾을 수 없는 종목이에요. 티커를 확인하거나 직접 입력해 주세요",
  NETWORK: "시세를 불러오지 못했어요. 인터넷 연결을 확인하거나 직접 입력해 주세요",
};

/** 설정 페이지로 이동해서 API 키 입력칸을 눈에 띄게 해요 */
function goToApiKeySetting() {
  showPage("settings"); // nav.js
  const card = $("settingsCard");
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.add("attention");
  setTimeout(() => card.classList.remove("attention"), 1500);
  $("apiKey").focus({ preventScroll: true });
}

// 시세 요청 번호. 응답을 기다리는 사이 종목을 바꾸거나 가격을 직접 입력하면,
// 번호를 올려서 늦게 도착한 이전 응답은 무시해요.
let quoteRequestId = 0;

/** 시세 불러오기 버튼을 원래 상태로 */
function resetFetchButton() {
  $("fetchPriceBtn").disabled = false;
  $("fetchPriceBtn").textContent = "시세 불러오기";
}

/** 기다리는 중인 시세 요청을 취소해요 (응답이 와도 무시) */
function cancelPendingQuote() {
  quoteRequestId++;
  resetFetchButton();
}

/**
 * 고른 종목의 현재가를 불러와 입력칸에 넣어요.
 * - 버튼을 눌렀을 때: fetchCurrentPrice()
 * - 종목을 골랐을 때 자동으로: fetchCurrentPrice({ auto: true })
 *   자동일 때는 조용히 동작해요. 키가 없어도 설정으로 이동하지 않고 안내만 해요.
 */
async function fetchCurrentPrice({ auto = false } = {}) {
  if (state.market !== "US") return; // 한국 주식은 직접 입력

  const stock = getCurrentStock();
  if (!stock) {
    if (!auto) showToast("종목을 먼저 검색해 주세요");
    return;
  }

  const apiKey = loadApiKey();
  if (!apiKey) {
    if (auto) return; // 기본 안내 문구에 "키를 넣으면 자동으로 채워져요"가 이미 있어요
    showToast("설정에서 Finnhub API 키를 먼저 입력해 주세요");
    return goToApiKeySetting();
  }

  const myId = ++quoteRequestId;
  const btn = $("fetchPriceBtn");
  btn.disabled = true;
  btn.textContent = "불러오는 중…";
  setPriceHint(`${stock.ticker} 시세를 불러오는 중이에요…`);

  // 종목을 새로 골랐다면 이전 종목의 가격은 틀린 값이니 먼저 비워요
  if (auto) {
    setMoney("currentPrice", 0);
    update();
  }

  try {
    const quote = await fetchUsQuote(stock.ticker, apiKey); // api.js
    if (myId !== quoteRequestId) return; // 그새 종목을 바꿨거나 직접 입력했으면 이 결과는 버려요
    setMoney("currentPrice", quote.price); // 달러 값. 원화로 보는 중이면 원화로 바꿔서 보여줘요
    showQuoteHint(stock.ticker, quote);
    update();
  } catch (err) {
    if (myId !== quoteRequestId) return;
    const message = QUOTE_ERROR_MESSAGES[err.code] || QUOTE_ERROR_MESSAGES.NETWORK;
    setPriceHint(message, true);
    showToast(message);
    // 버튼을 직접 눌렀을 때만 설정으로 이동 (자동일 때 화면이 갑자기 움직이면 당황스러우니까)
    if (err.code === "BAD_KEY" && !auto) goToApiKeySetting();
  } finally {
    if (myId === quoteRequestId) resetFetchButton();
  }
}

// ---------------------------------------------------------
// 1-3. 설정: API 키 저장
// ---------------------------------------------------------

/** 키 입력칸 아래 상태 문구 */
function renderApiKeyStatus(text, warn = false) {
  const hint = $("apiKeyHint");
  hint.textContent = text || (loadApiKey() ? "✓ 키가 저장되어 있어요" : "아직 키가 없어요. 미국 주식 시세를 불러오려면 필요해요");
  hint.classList.toggle("warn", warn);
}

/**
 * 저장 버튼: 키가 진짜 동작하는지 AAPL 시세로 한 번 확인한 뒤 저장해요.
 * - 키가 틀렸으면 저장하지 않아요.
 * - 인터넷 문제로 확인을 못 했으면 일단 저장해요. (나중에 시세 불러올 때 다시 확인돼요)
 */
async function saveApiKeyFromInput() {
  const key = $("apiKey").value.trim();
  if (!key) {
    saveApiKey("");
    renderApiKeyStatus();
    setPriceHintDefault();
    return showToast("API 키를 지웠어요");
  }

  const btn = $("apiKeySaveBtn");
  btn.disabled = true;
  renderApiKeyStatus("키를 확인하는 중이에요…");

  try {
    await fetchUsQuote("AAPL", key);
    saveApiKey(key);
    renderApiKeyStatus("✓ 키가 확인됐고 저장했어요");
    setPriceHintDefault(); // "키를 넣으면…" 안내를 "자동으로 채워져요"로
    showToast("API 키를 저장했어요");
  } catch (err) {
    if (err.code === "BAD_KEY") {
      renderApiKeyStatus("키가 올바르지 않아요. 복사한 키를 다시 확인해 주세요 (저장 안 됨)", true);
    } else {
      saveApiKey(key);
      renderApiKeyStatus("저장했어요. 다만 지금은 키를 확인하지 못했어요 (인터넷 연결 확인)", true);
    }
  } finally {
    btn.disabled = false;
  }
}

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
// 2-2. 즐겨찾기 ⭐ (7-4). 저장은 storage.js가 해요
// ---------------------------------------------------------

/** 즐겨찾기 버튼과 화면에 보일 이름: 미국은 티커(TSLA), 한국은 종목명(삼성전자. 코드는 외우기 어려우니까) */
function favLabel(market, stock) {
  return market === "US" ? stock.ticker : stock.name;
}

/** 저장된 즐겨찾기 → 종목 정보. 내장 목록에 있으면 그 정보를(한글명 포함) 써요 */
function favToStock(fav) {
  return STOCKS[fav.market].find((s) => s.ticker === fav.ticker)
    || { ticker: fav.ticker, name: fav.name, nameKo: fav.nameKo };
}

// 즐겨찾기 편집 중인지 (7-12). "✎ 편집"을 누르면 true, "완료"를 누르면 false
let favEditing = false;

/** 편집 중 버튼 하나: ◀ 이름 ▶ ✕ */
function makeFavEditItem(fav, index, count) {
  const item = document.createElement("span");
  item.className = "fav-edit-item";

  const name = favLabel(fav.market, fav);
  const addBtn = (text, cls, label, disabled, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    b.setAttribute("aria-label", `${name} ${label}`);
    b.title = label;
    b.disabled = disabled;
    b.dataset.ticker = fav.ticker; // 다시 그린 뒤 같은 버튼에 포커스를 돌려주려고
    b.addEventListener("click", onClick);
    item.appendChild(b);
  };

  addBtn("◀", "fav-move fav-move-prev", "앞으로", index === 0, () => moveCurrentFavorite(fav, -1));
  const label = document.createElement("span");
  label.className = "fav-edit-name";
  label.textContent = name; // textContent: 이름에 태그가 섞여도 안전
  label.title = `${stockDisplayName(fav)} (${fav.ticker})`;
  item.appendChild(label);
  addBtn("▶", "fav-move fav-move-next", "뒤로", index === count - 1, () => moveCurrentFavorite(fav, 1));
  addBtn("✕", "fav-remove", "즐겨찾기에서 빼기", false, () => removeCurrentFavorite(fav));
  return item;
}

/** ◀/▶: 순서 바꾸기. 키보드로 계속 누를 수 있게 같은 버튼에 포커스를 돌려줘요 */
function moveCurrentFavorite(fav, step) {
  if (!moveFavorite(fav.market, fav.ticker, step)) return; // storage.js
  renderFavorites();
  const cls = step < 0 ? "fav-move-prev" : "fav-move-next";
  const btn = [...$("favChips").querySelectorAll("." + cls)].find((b) => b.dataset.ticker === fav.ticker);
  if (btn && !btn.disabled) btn.focus();
}

/** ✕: 즐겨찾기에서 빼기. 다 빼면 편집도 끝나요 */
function removeCurrentFavorite(fav) {
  removeFavorite(fav.market, fav.ticker); // storage.js
  if (loadFavorites(state.market).length === 0) favEditing = false;
  renderFavorites();
  showToast(`${favLabel(fav.market, fav)} 즐겨찾기에서 뺐어요`);
}

/** ☆/★ 버튼과 즐겨찾기 버튼 줄을 다시 그려요. 종목이나 시장이 바뀔 때, 즐겨찾기를 켜고 끌 때 불러요 */
function renderFavorites() {
  const stock = state.selectedStock;

  // ① 고른 종목 옆 ☆/★ 버튼
  const on = Boolean(stock) && isFavorite(state.market, stock.ticker);
  const btn = $("favToggle");
  btn.textContent = on ? "★" : "☆";
  btn.classList.toggle("on", on);
  btn.setAttribute("aria-pressed", String(on));
  btn.title = on ? "즐겨찾기에서 빼기" : "즐겨찾기에 추가";
  btn.setAttribute("aria-label", btn.title);

  // ② 검색칸 아래 즐겨찾기 버튼 줄 (지금 시장 것만)
  const box = $("favChips");
  box.innerHTML = "";
  const favs = loadFavorites(state.market);
  if (favs.length === 0) favEditing = false; // 시장을 바꿨는데 그 시장 즐겨찾기가 없을 때도
  box.hidden = favs.length === 0;
  box.classList.toggle("editing", favEditing);
  favs.forEach((fav, index) => {
    if (favEditing) {
      box.appendChild(makeFavEditItem(fav, index, favs.length));
      return;
    }
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "fav-chip" + (stock && stock.ticker === fav.ticker ? " active" : "");
    chip.textContent = favLabel(fav.market, fav); // textContent: 이름에 태그가 섞여도 안전
    chip.title = `${stockDisplayName(fav)} (${fav.ticker})`;
    chip.addEventListener("click", () => chooseStock(favToStock(fav)));
    box.appendChild(chip);
  });

  // ③ 줄 끝의 "✎ 편집" / "완료" 버튼 (7-12)
  if (favs.length > 0) {
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "fav-edit-btn";
    edit.id = "favEditBtn";
    edit.textContent = favEditing ? "완료" : "✎ 편집";
    edit.setAttribute("aria-pressed", String(favEditing));
    edit.addEventListener("click", () => {
      favEditing = !favEditing;
      renderFavorites();
      $("favEditBtn").focus();
    });
    box.appendChild(edit);
  }
}

/** ☆ 버튼을 눌렀을 때: 즐겨찾기 켜기/끄기 */
function toggleCurrentFavorite() {
  const stock = state.selectedStock;
  if (!stock) return;
  const on = toggleFavorite(state.market, stock); // storage.js
  renderFavorites();
  const name = favLabel(state.market, stock);
  showToast(on ? `⭐ ${name} 즐겨찾기에 추가했어요` : `${name} 즐겨찾기에서 뺐어요`);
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

// ---------------------------------------------------------
// 3-2. 금액 표시 통화 (달러 / 원화). 입력칸과 결과에 모두 적용돼요
// ---------------------------------------------------------
function setCurrency(currency) {
  state.currency = currency;
  // 7-5부터 버튼은 상단 요약 줄 한 곳에만 있어요
  document.querySelectorAll(".currency-toggle .segment").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.currency === currency);
  });
  renderMoneyFields();
  update();
}

/** 통화 버튼 아래 안내 문구 */
function updateCurrencyNote() {
  const note = $("currencyNote");
  note.classList.remove("warn");

  if (state.currency !== "KRW" || state.market !== "US") {
    note.textContent = ""; // 달러로 보는 중이거나 한국 주식이면 안내할 게 없어요
  } else if (showInKrw()) {
    note.textContent = `입력칸과 결과를 1 USD = ${getFxRate().toLocaleString("ko-KR")}원으로 환산했어요 · 수익률(%)은 달러 기준과 같아요`;
  } else {
    note.textContent = "환율이 없어서 달러로 보여줘요. 설정에서 '적용 환율'을 입력해 주세요";
    note.classList.add("warn");
  }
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

// ---------------------------------------------------------
// 4. 내 종목 저장 / 불러오기 / 삭제
// ---------------------------------------------------------
function saveCurrentHolding() {
  const stock = getCurrentStock();
  const qty = toNumber($("holdQty").value);
  const avg = getMoney("holdAvg"); // 원화로 입력했어도 달러(진짜 값)로 저장해요

  // 입력값 확인
  if (!stock) return showToast("종목을 먼저 검색해 주세요");
  if (qty <= 0) return showToast("보유 수량을 입력해 주세요");
  if (avg <= 0) return showToast("평균 매입 단가를 입력해 주세요");

  const { item, isNew } = upsertHolding({
    market: state.market,
    ticker: stock.ticker,
    name: stockDisplayName(stock),
    qty,
    avg,
    memo: $("holdMemo").value, // 앞뒤 공백 정리는 storage.js가 해요
    plan: readPlanFromForm(),  // 추가 매수 계획 + 시나리오 (7-10). 비어 있으면 storage.js가 null로
  });

  renderSavedList();
  setMemo(normalizeMemo($("holdMemo").value), true); // 저장된 모양(공백 정리)으로 맞추고 "바뀜" 안내 끄기. 이제 저장된 메모예요
  updatePlanHint();
  const planText = item.plan ? " (추가 매수 계획 포함)" : "";
  showToast((isNew ? "내 종목에 저장했어요" : "저장된 내용을 업데이트했어요") + planText);
}

/**
 * 내 종목 목록의 평단 표시 (7-9)
 *  - 한국 종목: 원래 원화 → 1,234원
 *  - 미국 종목 + 달러로 보기: $250.00
 *  - 미국 종목 + 원화로 보기(환율 있음): 337,500원 ($250.00)
 *    저장된 진짜 값은 달러이고, 원화는 "지금 환율"로 바꾼 값이라 달러도 함께 보여줘요.
 *  ※ 지금 보고 있는 시장과 상관없이 $/₩ 선택을 따라요. (한국 시장에서는 버튼이 숨겨지지만 선택은 기억해요)
 */
function formatSavedAvg(h) {
  const usd = formatMoney(h.avg, h.market);
  if (h.market !== "US" || state.currency !== "KRW" || !(getFxRate() > 0)) return usd;
  return `${formatMoney(convertToKrw(h.avg, getFxRate()), "KR")} (${usd})`;
}

function loadHoldingToForm(h) {
  setMarket(h.market); // 시장 먼저 바꾸고 (다른 시장이면 이때 숫자 칸이 비워져요)
  // 같은 시장의 다른 종목이면 여기서 비워요 (이전 종목의 가격, 추가 매수 계획이 남지 않게)
  if (formTicker !== null && formTicker !== h.ticker) clearNumberInputs();

  // 목록에 있는 종목이면 그 정보를, 없으면 저장된 이름을 사용
  const stock = STOCKS[h.market].find((s) => s.ticker === h.ticker) || { ticker: h.ticker, name: h.name };
  $("stockSearch").value = h.ticker;
  setSelectedStock(stock);

  setNumberInput($("holdQty"), h.qty, 4);
  setMoney("holdAvg", h.avg); // 저장된 값은 진짜 값(미국 = 달러)
  applySavedPlan(h);          // 저장된 추가 매수 계획 + 시나리오 (7-10)
  formTicker = h.ticker;      // 입력칸은 이제 이 종목 것
  update();
  showToast(`${h.name} 불러왔어요`);
  fetchCurrentPrice({ auto: true }); // 미국 주식이면 최신 시세도 자동으로
}

function renderSavedList() {
  const list = loadHoldings();
  const ul = $("savedList");
  ul.innerHTML = "";

  $("savedEmpty").hidden = list.length > 0;
  $("savedCount").textContent = list.length;

  list.forEach((h) => {
    const li = document.createElement("li");
    li.className = "saved-item";

    // 왼쪽: 종목 정보 (누르면 불러오기)
    const info = document.createElement("button");
    info.type = "button";
    info.className = "saved-info";
    info.innerHTML = `
      <span class="saved-name"></span>
      <span class="saved-meta"></span>`;
    // textContent로 넣는 이유: 사용자가 입력한 글자에 HTML 태그가 섞여 있어도 안전하게 표시
    info.querySelector(".saved-name").textContent = `${h.market === "US" ? "🇺🇸" : "🇰🇷"} ${h.name}`;
    info.querySelector(".saved-meta").textContent =
      `${h.ticker} · ${formatQty(h.qty)}주 · 평단 ${formatSavedAvg(h)}`;
    // 메모가 있으면 미리보기 (최대 2줄, CSS가 넘치는 부분을 …로 잘라요)
    if (h.memo) {
      const memo = document.createElement("span");
      memo.className = "saved-memo";
      memo.textContent = `📝 ${h.memo}`;
      info.appendChild(memo);
    }
    info.addEventListener("click", () => loadHoldingToForm(h));

    // 오른쪽: 삭제 버튼
    const del = document.createElement("button");
    del.type = "button";
    del.className = "saved-delete";
    del.setAttribute("aria-label", "삭제");
    del.textContent = "×";
    del.addEventListener("click", () => {
      if (confirm(`${h.name} 종목을 삭제할까요?`)) {
        deleteHolding(h.id);
        renderSavedList();
        updateMemoHint(); // 지운 종목이 지금 보고 있는 종목이면 "바뀜" 안내도 꺼져요
        showToast("삭제했어요");
      }
    });

    li.append(info, del);
    ul.appendChild(li);
  });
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
