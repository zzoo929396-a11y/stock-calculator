// =========================================================
// quote.js — 미국 주식 시세 (Finnhub)
// 시세 불러오기 버튼, 늦게 온 응답 버리기, 설정의 API 키 저장
// 인터넷 요청 자체는 api.js가 해요. app.js에서 나눴어요 (7단계 마무리).
// =========================================================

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
