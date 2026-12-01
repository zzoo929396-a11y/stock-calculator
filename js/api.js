// =========================================================
// api.js — 인터넷에서 데이터를 불러오는 파일
//
// 1) USD/KRW 환율: 키가 필요 없는 무료 API 두 곳을 차례로 시도하고,
//    둘 다 실패하면 마지막으로 불러왔던 환율(저장본)을 사용해요.
// 2) 미국 주식 시세: Finnhub (무료 가입 후 받은 API 키가 필요해요)
// =========================================================

const FX_CACHE_KEY = "watertaki.fxRate"; // 마지막으로 불러온 환율을 저장하는 키

// 환율을 알려주는 곳 목록. 위에서부터 차례로 시도해요.
// parse: 받은 응답(JSON)에서 { rate, updatedAt }을 꺼내는 함수
const FX_SOURCES = [
  {
    name: "ExchangeRate-API",
    url: "https://open.er-api.com/v6/latest/USD",
    parse: (data) => ({
      rate: data.rates && data.rates.KRW,
      updatedAt: data.time_last_update_unix * 1000, // 초 → 밀리초
    }),
  },
  {
    name: "Frankfurter",
    url: "https://api.frankfurter.dev/v1/latest?from=USD&to=KRW",
    parse: (data) => ({
      rate: data.rates && data.rates.KRW,
      updatedAt: new Date(data.date).getTime(),
    }),
  },
];

/**
 * 주소(url)에서 JSON을 받아와요.
 * 5초 안에 답이 없으면 포기해요. (인터넷이 느려도 앱이 멈춰 있지 않게)
 */
async function fetchJson(url, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status; // 401(키 오류), 429(너무 자주 요청) 등을 구분하려고 숫자도 담아둬요
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** 환율 값이 정상인지 확인해요 (숫자이고 0보다 커야 해요) */
function isValidRate(rate) {
  return typeof rate === "number" && Number.isFinite(rate) && rate > 0;
}

/**
 * USD/KRW 환율을 불러와요.
 * 성공하면 { rate: 1343.04, updatedAt: 밀리초, source: "ExchangeRate-API" }를 돌려줘요.
 * 모든 곳이 실패하면 에러를 던져요. (부르는 쪽에서 try/catch로 처리)
 */
async function fetchUsdKrwRate() {
  for (const src of FX_SOURCES) {
    try {
      const { rate, updatedAt } = src.parse(await fetchJson(src.url));
      if (isValidRate(rate)) {
        const result = { rate, updatedAt: updatedAt || Date.now(), source: src.name };
        saveFxCache(result); // 다음에 인터넷이 안 될 때를 대비해 저장
        return result;
      }
    } catch (err) {
      console.warn(`${src.name} 환율 불러오기 실패:`, err.message);
      // 실패하면 다음 곳을 시도해요
    }
  }
  throw new Error("환율을 불러오지 못했어요");
}

// ---------------------------------------------------------
// 마지막으로 불러온 환율 저장 / 꺼내기 (localStorage)
// ---------------------------------------------------------
function saveFxCache(data) {
  localStorage.setItem(FX_CACHE_KEY, JSON.stringify(data));
}

/** 저장된 환율을 꺼내요. 없거나 망가졌으면 null */
function loadFxCache() {
  try {
    const data = JSON.parse(localStorage.getItem(FX_CACHE_KEY));
    return data && isValidRate(data.rate) ? data : null;
  } catch {
    return null;
  }
}

// =========================================================
// 2. 미국 주식 시세 (Finnhub)
// =========================================================

const API_KEY_STORAGE = "watertaki.finnhubKey"; // API 키를 저장하는 키 (이 브라우저에만 저장돼요)

/** 저장된 Finnhub API 키. 없으면 "" */
function loadApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || "";
}

/** API 키 저장. 빈 값이면 지워요 */
function saveApiKey(key) {
  if (key) localStorage.setItem(API_KEY_STORAGE, key);
  else localStorage.removeItem(API_KEY_STORAGE);
}

/**
 * 시세를 못 불러왔을 때 쓰는 에러. code로 이유를 구분해요.
 *   BAD_KEY    : API 키가 틀렸거나 없음
 *   RATE_LIMIT : 너무 자주 요청함 (무료는 1분에 60번까지)
 *   NOT_FOUND  : 없는 티커이거나 시세를 줄 수 없는 종목
 *   NETWORK    : 인터넷 연결 문제 또는 응답 없음
 */
function quoteError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

/**
 * Finnhub 응답(JSON)에서 필요한 값만 꺼내요. (인터넷 없이 테스트할 수 있게 따로 분리)
 * Finnhub는 없는 티커에도 에러 대신 { c: 0, ... }을 돌려줘요. 그래서 c가 0이면 "못 찾음"으로 처리해요.
 *   c: 현재가, d: 전일 대비 변화(달러), dp: 전일 대비 변화율(%), pc: 전일 종가, t: 시각(초)
 */
function parseFinnhubQuote(data) {
  if (!data || typeof data.c !== "number" || !(data.c > 0)) throw quoteError("NOT_FOUND");
  return {
    price: data.c,
    change: typeof data.d === "number" ? data.d : null,
    changePercent: typeof data.dp === "number" ? data.dp : null,
    prevClose: data.pc || null,
    updatedAt: data.t ? data.t * 1000 : Date.now(), // 초 → 밀리초
  };
}

/**
 * 미국 주식 현재가를 불러와요.
 * 성공하면 { price, change, changePercent, prevClose, updatedAt }를 돌려줘요.
 * 실패하면 quoteError(코드)를 던져요.
 */
async function fetchUsQuote(ticker, apiKey) {
  if (!apiKey) throw quoteError("BAD_KEY");
  // encodeURIComponent: 주소에 넣으면 안 되는 글자(공백, & 등)를 안전하게 바꿔줘요
  const url = "https://finnhub.io/api/v1/quote?symbol=" + encodeURIComponent(ticker) +
    "&token=" + encodeURIComponent(apiKey);

  let data;
  try {
    data = await fetchJson(url);
  } catch (err) {
    if (err.status === 401) throw quoteError("BAD_KEY");
    if (err.status === 429) throw quoteError("RATE_LIMIT");
    if (err.status === 403) throw quoteError("NOT_FOUND"); // 무료 키로는 볼 수 없는 종목
    throw quoteError("NETWORK");
  }
  return parseFinnhubQuote(data);
}

// =========================================================
// 3. 미국 종목 검색 (Finnhub)
// =========================================================

// 미국 티커 모양만 통과시켜요: 영문 대문자/숫자 + (선택) ".한 글자"
// 통과: AAPL, BRK.B   걸러냄: AAPL.MX(멕시코 거래소), 005930.KS(한국) 같은 다른 나라 종목
const US_TICKER_PATTERN = /^[A-Z0-9]+(\.[A-Z])?$/;

/**
 * Finnhub 검색 응답에서 종목 목록을 꺼내요. (인터넷 없이 테스트할 수 있게 따로 분리)
 * 응답 예) { count: 2, result: [{ symbol: "AAPL", description: "APPLE INC", type: "Common Stock" }, ...] }
 * 돌려주는 값) [{ ticker: "AAPL", name: "APPLE INC" }, ...]  (앱의 종목 목록과 같은 모양)
 */
function parseFinnhubSearch(data) {
  if (!data || !Array.isArray(data.result)) return [];
  const seen = new Set();
  const list = [];
  for (const r of data.result) {
    const ticker = String(r.symbol || "").toUpperCase();
    if (!US_TICKER_PATTERN.test(ticker) || seen.has(ticker)) continue; // 모양이 다르거나 중복이면 건너뛰기
    seen.add(ticker);
    list.push({ ticker, name: r.description || ticker });
  }
  return list;
}

/**
 * 미국 종목을 검색해요. 성공하면 [{ ticker, name }, ...]
 * 실패하면 quoteError(코드)를 던져요. (시세와 같은 에러 코드)
 */
async function searchUsSymbols(query, apiKey) {
  if (!apiKey) throw quoteError("BAD_KEY");
  const url = "https://finnhub.io/api/v1/search?q=" + encodeURIComponent(query) +
    "&exchange=US&token=" + encodeURIComponent(apiKey);
  try {
    return parseFinnhubSearch(await fetchJson(url));
  } catch (err) {
    if (err.status === 401) throw quoteError("BAD_KEY");
    if (err.status === 429) throw quoteError("RATE_LIMIT");
    throw quoteError("NETWORK");
  }
}
