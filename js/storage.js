// =========================================================
// 내 종목 저장 (localStorage)
//
// localStorage는 브라우저 안의 작은 저장 공간이에요.
//  - 창을 닫거나 컴퓨터를 꺼도 유지돼요.
//  - 문자열만 저장할 수 있어서, 배열/객체는 JSON 문자열로 바꿔서 저장해요.
//    JSON.stringify(값) → 문자열 / JSON.parse(문자열) → 값
//  - 같은 브라우저에서만 보여요. (다른 기기와 공유되지는 않아요)
// =========================================================

const STORAGE_KEY = "watertaki.holdings";

/** 저장된 종목 목록 불러오기 (없으면 빈 배열) */
function loadHoldings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // 저장 내용이 망가져 있어도 앱이 멈추지 않도록
  }
}

/** 목록 전체를 저장 */
function saveHoldings(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

const MEMO_MAX_LENGTH = 500; // 메모 최대 글자 수

/**
 * 메모 정리: 앞뒤 공백 지우기 + 최대 글자 수 자르기. 메모가 없으면 ""
 * 예) "  80달러 오면 추가 매수 \n" → "80달러 오면 추가 매수"
 */
function normalizeMemo(text) {
  return String(text ?? "").trim().slice(0, MEMO_MAX_LENGTH);
}

/** 종목 id 만들기: "US:TSLA", "KR:005930" */
function holdingId(market, ticker) {
  return `${market}:${ticker}`;
}

/** 저장된 종목 하나 찾기. 없으면 null */
function findHolding(market, ticker) {
  return loadHoldings().find((h) => h.id === holdingId(market, ticker)) || null;
}

/**
 * 종목 하나를 저장해요.
 * 같은 종목(시장+티커)이 이미 있으면 새 값으로 덮어써요.
 * holding 예: { market: "US", ticker: "TSLA", name: "Tesla · 테슬라", qty: 10, avg: 250, memo: "실적 발표 후 다시 보기" }
 * 메모는 6단계에서 추가했어요. 그전에 저장한 종목에는 memo가 없을 수 있어서, 읽을 때는 h.memo || "" 로 읽어요.
 */
function upsertHolding(holding) {
  const list = loadHoldings();
  const id = holdingId(holding.market, holding.ticker);
  const item = { ...holding, memo: normalizeMemo(holding.memo), id, savedAt: Date.now() };

  const index = list.findIndex((h) => h.id === id);
  if (index >= 0) list[index] = item; // 이미 있으면 교체
  else list.push(item);               // 없으면 추가

  saveHoldings(list);
  return { item, isNew: index < 0 };
}

/** 종목 하나 삭제 */
function deleteHolding(id) {
  saveHoldings(loadHoldings().filter((h) => h.id !== id));
}

// =========================================================
// 즐겨찾기 ⭐ (7-4)
// "내 종목"과 따로 저장해요. 보유하지 않은 종목도 표시해 두고 빠르게 고를 수 있어요.
// 저장 모양: [{ id: "US:TSLA", market: "US", ticker: "TSLA", name: "Tesla", nameKo: "테슬라" }, ...]
// 추가한 순서대로 보여줘요.
// =========================================================

const FAVORITES_KEY = "watertaki.favorites";

/** 즐겨찾기 목록 (없거나 망가졌으면 빈 배열). market을 주면 그 시장 것만 */
function loadFavorites(market) {
  let list;
  try {
    list = JSON.parse(localStorage.getItem(FAVORITES_KEY));
  } catch {
    list = null;
  }
  if (!Array.isArray(list)) return [];
  return market ? list.filter((f) => f.market === market) : list;
}

/** 즐겨찾기인지 */
function isFavorite(market, ticker) {
  const id = holdingId(market, ticker);
  return loadFavorites().some((f) => f.id === id);
}

/**
 * 즐겨찾기 켜기/끄기. 이미 있으면 빼고, 없으면 맨 뒤에 넣어요.
 * 돌려주는 값: 즐겨찾기가 됐으면 true, 빠졌으면 false
 */
function toggleFavorite(market, stock) {
  const list = loadFavorites();
  const id = holdingId(market, stock.ticker);
  const index = list.findIndex((f) => f.id === id);

  if (index >= 0) {
    list.splice(index, 1);
  } else {
    const fav = { id, market, ticker: stock.ticker, name: stock.name };
    if (stock.nameKo) fav.nameKo = stock.nameKo;
    list.push(fav);
  }
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  return index < 0;
}
