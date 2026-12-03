// =========================================================
// tests/flow.js — 화면 흐름 통합 테스트 (7단계)
//
// index.html 주소 끝이 #flowtest일 때만 불려요. (평소에는 불리지 않아요)
// tests/flow.html을 열면 앱을 PC 폭과 휴대폰 폭으로 한 번씩 열어서 자동으로 실행해요.
//
// 이 파일은 app.js보다 "먼저" 불려요. 그래야 두 가지를 미리 해 둘 수 있어요.
//  1) 실제 저장 데이터를 백업하고 비워요. (테스트가 끝나면 되돌려요)
//  2) 인터넷 함수(환율, 시세, 검색)를 가짜로 바꿔요. 그래서 항상 같은 결과가 나와요.
// 실제 테스트는 화면이 다 준비된 뒤(load 이벤트) 시작해요.
// =========================================================

// ---------------------------------------------------------
// 1. 실제 저장 데이터 보호
// ---------------------------------------------------------
const FLOW_KEYS = ["watertaki.holdings", "watertaki.fxRate", "watertaki.finnhubKey", "watertaki.favorites", "watertaki.lastPage"];
const FLOW_BACKUP_KEY = "watertaki.flowBackup";

/** 백업해 둔 실제 데이터를 되돌려요 */
function flowRestoreStorage() {
  const raw = localStorage.getItem(FLOW_BACKUP_KEY);
  if (raw === null) return;
  const backup = JSON.parse(raw);
  FLOW_KEYS.forEach((k) => {
    // == null: 값이 없었거나(null), 예전 백업이라 키 자체가 없으면(undefined) 지워요
    if (backup[k] == null) localStorage.removeItem(k);
    else localStorage.setItem(k, backup[k]);
  });
  localStorage.removeItem(FLOW_BACKUP_KEY);
}

// 지난번 테스트가 중간에 멈춰서 백업이 남아 있으면, 그게 진짜 데이터예요. 먼저 되돌려요.
flowRestoreStorage();
localStorage.setItem(FLOW_BACKUP_KEY, JSON.stringify(
  Object.fromEntries(FLOW_KEYS.map((k) => [k, localStorage.getItem(k)]))
));
FLOW_KEYS.forEach((k) => localStorage.removeItem(k));
localStorage.setItem("watertaki.finnhubKey", "FAKE-TEST-KEY"); // 자동 시세가 동작하도록 가짜 키
window.addEventListener("pagehide", flowRestoreStorage); // 테스트 중에 창을 닫아도 되돌려요
// nav.js는 이 파일보다 먼저 불려서, 실제로 마지막에 보던 페이지로 열려 있어요.
// 저장 데이터를 비웠으니 시작 페이지를 다시 골라요 (→ 홈)
openStartPage();

// ---------------------------------------------------------
// 2. 가짜 인터넷 함수 (api.js의 함수를 덮어써요)
// ---------------------------------------------------------
const fake = {
  fxRate: 1350,
  prices: { TSLA: 250, AAPL: 200, NVDA: 100, GME: 25 },
  quoteDelay: {},   // 티커별 응답 시간(밀리초). 늦게 오는 응답을 흉내 낼 때 써요
  quoteCalls: 0,
  searchCalls: 0,
};

const flowSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

window.fetchUsdKrwRate = async () => {
  await flowSleep(10);
  return { rate: fake.fxRate, updatedAt: Date.UTC(2026, 10, 27, 0, 0), source: "가짜 환율" };
};

window.fetchUsQuote = async (ticker, apiKey) => {
  fake.quoteCalls++;
  await flowSleep(fake.quoteDelay[ticker] ?? 20);
  if (apiKey !== "FAKE-TEST-KEY") throw quoteError("BAD_KEY");
  const price = fake.prices[ticker];
  if (!price) throw quoteError("NOT_FOUND");
  return { price, change: 1, changePercent: 1.5, prevClose: price - 1, updatedAt: Date.now() };
};

window.searchUsSymbols = async (query) => {
  fake.searchCalls++;
  await flowSleep(20);
  return "gamestop".startsWith(query.toLowerCase()) || query.toLowerCase().startsWith("gm")
    ? [{ ticker: "GME", name: "GAMESTOP CORP-CLASS A" }]
    : [];
};

// ---------------------------------------------------------
// 3. 테스트 도구
// ---------------------------------------------------------
const flowLines = []; // { section } 또는 { name, ok, detail }
let flowPass = 0, flowFail = 0;

function section(title) {
  flowLines.push({ section: title });
}

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? flowPass++ : flowFail++;
  flowLines.push({
    name, ok,
    detail: ok ? "" : `결과: ${JSON.stringify(actual)}, 기대: ${JSON.stringify(expected)}`,
  });
}

const el = (id) => document.getElementById(id);
const txt = (id) => el(id).textContent.trim();
const val = (id) => el(id).value;
const isHidden = (node) => node.hidden;

/** 사용자가 입력칸에 글자를 쓴 것처럼 흉내 내요. 다 쓰면 칸에서 나가요(blur) */
function type(target, text) {
  const input = typeof target === "string" ? el(target) : target;
  input.focus();
  input.value = text;
  if (input.setSelectionRange && input.type !== "number") input.setSelectionRange(text.length, text.length);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  input.blur();
}

/** 종목 검색칸에 입력해요. 목록이 닫히지 않게 칸에서 나가지 않아요 */
function typeSearch(text) {
  const input = el("stockSearch");
  input.focus();
  input.value = text;
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}

/** 자동완성 목록에 보이는 티커들 */
function suggestionTickers() {
  return [...document.querySelectorAll("#suggestions .suggestion-ticker")].map((s) => s.textContent);
}

/** 자동완성 목록에서 티커를 골라요 (마우스로 누른 것처럼) */
function pick(ticker) {
  const li = [...document.querySelectorAll("#suggestions .suggestion")]
    .find((s) => s.querySelector(".suggestion-ticker").textContent === ticker);
  if (!li) throw new Error(`자동완성 목록에 ${ticker}가 없어요`);
  li.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  el("stockSearch").blur();
}

function click(node) {
  node.click();
}

/** 조건이 맞을 때까지 기다려요 (최대 timeout 밀리초) */
async function waitFor(cond, timeout = 2000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeout) return false;
    await flowSleep(10);
  }
  return true;
}

/** 가로로 넘치는 부분이 없는지 (휴대폰에서 옆으로 밀리면 안 돼요) */
/** 메뉴를 눌러서 페이지 이동 (7-5) */
const navItem = (name) => document.querySelector(`.nav-item[data-go="${name}"]`);
function goPage(name) {
  click(navItem(name));
}

/** 지금 보이는 페이지 이름들 (항상 하나여야 해요) */
function visiblePages() {
  return [...document.querySelectorAll(".page")].filter((p) => !p.hidden).map((p) => p.dataset.page);
}

function noOverflow() {
  return document.documentElement.scrollWidth <= window.innerWidth;
}

const currencyBtn = (cur) => document.querySelector(`#currencyToggle .segment[data-currency="${cur}"]`);
const marketBtn = (m) => document.querySelector(`#marketToggle .segment[data-market="${m}"]`);
const modeBtn = (m) => document.querySelector(`#buyModeToggle .segment[data-mode="${m}"]`);
const scenarioRows = () => [...document.querySelectorAll("#scenarioList .scenario-row")];
const scenarioInputs = (row) => row.querySelectorAll("input"); // [가격, 금액, 수량]
const compareCards = () => [...document.querySelectorAll("#compareGrid .compare-item")];
const cardTitle = (c) => c.querySelector(".compare-title").textContent;
const cardLine = (c, name) => {
  const line = [...c.querySelectorAll(".compare-line")].find((l) => l.firstChild.textContent === name);
  return line ? line.lastChild.textContent : null;
};

// ---------------------------------------------------------
// 4. 테스트 시나리오: 종목 검색 → 시세 → 보유 입력 → 시나리오 비교 → 저장 → 불러오기
// ---------------------------------------------------------
async function runFlow() {
  await waitFor(() => val("fxRate") !== "");

  // ----- 1. 처음 화면 -----
  section("1. 처음 화면");
  check("환율 자동 입력 (가짜 1,350원)", val("fxRate"), "1,350");
  check("환율 기준 안내", txt("fxHint").includes("가짜 환율"), true);
  check("내 종목 0개", txt("savedCount"), "0");
  check("내 종목 빈 안내 보임", isHidden(el("savedEmpty")), false);
  check("결과는 —", txt("newAvg"), "—");
  check("키가 있으면 '자동으로 채워져요' 안내", txt("priceHint").includes("자동으로 채워져요"), true);
  check("처음 화면에서 가로 넘침 없음", noOverflow(), true);

  // ----- 1-1. 메뉴와 페이지 (7-5) -----
  section("1-1. 메뉴와 페이지");
  check("처음엔 홈", visiblePages(), ["home"]);
  check("메뉴에서 홈이 선택됨", navItem("home").classList.contains("active"), true);
  check("홈: '이렇게 시작해요' 안내 보임", isHidden(el("homeGuide")), false);
  check("요약 줄: 종목을 골라 주세요", txt("summaryStock"), "🇺🇸 종목을 골라 주세요");
  for (const name of ["holdings", "buy", "scenario", "settings", "home"]) {
    goPage(name);
    check(`메뉴 '${name}' → 그 페이지만 보임`, visiblePages(), [name]);
  }
  check("메뉴는 하나만 선택됨", document.querySelectorAll(".nav-item.active").length, 1);
  // 마지막 페이지 기억 (7단계 마무리)
  goPage("scenario");
  check("페이지를 옮기면 이름을 저장", localStorage.getItem("watertaki.lastPage"), "scenario");
  goPage("home");
  check("홈으로 오면 홈을 저장", localStorage.getItem("watertaki.lastPage"), "home");
  check("시작 페이지: 저장된 페이지", pickStartPage("buy"), "buy");
  check("시작 페이지: 저장된 게 없으면 홈", pickStartPage(null), "home");
  check("시작 페이지: 이상한 값이면 홈", pickStartPage("nope"), "home");
  localStorage.setItem("watertaki.lastPage", "settings");
  openStartPage(); // 앱을 다시 연 것처럼
  check("다시 열면 마지막 페이지(설정)로", visiblePages(), ["settings"]);
  check("다시 열면 메뉴도 설정이 선택됨", navItem("settings").classList.contains("active"), true);
  localStorage.setItem("watertaki.lastPage", "nope");
  openStartPage();
  check("저장값이 이상하면 홈으로 열림", visiblePages(), ["home"]);
  click(document.querySelector('#homeGuide [data-go="holdings"]'));
  check("안내의 '내 종목 입력하기' 버튼 → 내 종목", visiblePages(), ["holdings"]);
  goPage("home");
  click(document.querySelector(".summary-info"));
  check("요약 줄을 누르면 → 내 종목", visiblePages(), ["holdings"]);
  // 메뉴 위치: 휴대폰은 화면 아래 탭바, PC는 왼쪽 사이드 메뉴
  const navBox = document.querySelector(".nav").getBoundingClientRect();
  if (window.innerWidth < 900) {
    check("휴대폰: 메뉴는 화면 아래 고정", getComputedStyle(document.querySelector(".nav")).position, "fixed");
    check("휴대폰: 탭바가 화면 맨 아래", Math.round(navBox.bottom), window.innerHeight);
    check("휴대폰: 메뉴 5개가 한 줄에", new Set([...document.querySelectorAll(".nav-item")].map((b) => Math.round(b.getBoundingClientRect().top))).size, 1);
  } else {
    check("PC: 메뉴는 왼쪽", navBox.right <= document.querySelector(".main").getBoundingClientRect().left, true);
    check("PC: 메뉴 5개가 세로로", new Set([...document.querySelectorAll(".nav-item")].map((b) => Math.round(b.getBoundingClientRect().left))).size, 1);
  }

  // ----- 2. 종목 검색 + 자동 시세 -----
  section("2. 종목 검색 → 시세 자동 불러오기");
  goPage("holdings");
  typeSearch("tes");
  check("'tes' 입력 → 첫 결과 TSLA", suggestionTickers()[0], "TSLA");
  fake.quoteDelay.TSLA = 60;
  pick("TSLA");
  check("선택 표시", txt("selectedStock").includes("(TSLA)"), true);
  check("고르면 자동완성 목록 닫힘", isHidden(el("suggestions")), true);
  check("불러오는 동안 현재 주가는 비워 둠", val("currentPrice"), "");
  check("버튼은 '불러오는 중…'", txt("fetchPriceBtn"), "불러오는 중…");
  await waitFor(() => val("currentPrice") !== "");
  check("현재 주가 = 가짜 시세 250", val("currentPrice"), "250");
  check("시세 안내 문구", txt("priceHint").includes("TSLA 현재가"), true);
  check("전일 대비 변화율", txt("priceHint").includes("전일 대비 +1.50%"), true);
  check("버튼 원래대로", txt("fetchPriceBtn"), "시세 불러오기");

  section("2-1. 늦게 온 시세는 버려요");
  fake.quoteDelay.TSLA = 150;
  fake.quoteDelay.AAPL = 20;
  typeSearch("tsla"); pick("TSLA");
  typeSearch("aapl"); pick("AAPL");
  await flowSleep(250);
  check("TSLA 응답이 늦게 와도 AAPL 가격(200) 유지", val("currentPrice"), "200");
  typeSearch("tsla"); pick("TSLA");
  type("currentPrice", "300");
  await flowSleep(250);
  check("불러오는 중에 직접 입력하면 늦은 시세로 덮어쓰지 않음", val("currentPrice"), "300");
  check("직접 입력하면 시세 안내도 기본 문구로", txt("priceHint").includes("TSLA 현재가"), false);
  fake.quoteDelay = {};

  section("2-2. 미국 전체 종목 검색 (가짜 Finnhub)");
  const calls0 = fake.searchCalls;
  typeSearch("gm");
  typeSearch("gme");
  check("내장 목록에는 GME가 없음", suggestionTickers().includes("GME"), false);
  // 0.4초 기다렸다가 요청해요. 컴퓨터가 느릴 수 있어서 시간을 정해 두지 않고, 결과가 나올 때까지 기다려요
  await waitFor(() => suggestionTickers().includes("GME"));
  check("검색 결과에 GME 덧붙음", suggestionTickers().includes("GME"), true);
  check("빠르게 두 글자 입력 → 요청은 1번", fake.searchCalls - calls0, 1);
  check("이름은 영문 그대로", el("suggestions").textContent.includes("GAMESTOP"), true);
  typeSearch("g");
  typeSearch("gme");
  check("같은 검색어는 기억해 둔 결과를 바로 보여줌", suggestionTickers().includes("GME"), true);
  await flowSleep(500);
  check("같은 검색어는 다시 요청하지 않음", fake.searchCalls - calls0, 1);
  pick("GME");
  await waitFor(() => val("currentPrice") === "25");
  check("GME 시세 자동 입력", val("currentPrice"), "25");
  type("currentPrice", ""); // 다음 단계에서 직접 입력할 거라 비워 둬요

  // ----- 3. 보유 입력과 계산 (10주 × $100, 현재가 $85, $80에 $800 추가) -----
  section("3. 보유 입력과 계산");
  goPage("holdings");
  type("currentPrice", "85");
  type("holdQty", "10");
  type("holdAvg", "100");
  check("요약 줄: 종목 + 현재가, 수량, 평단",
    [txt("summaryStock"), txt("summaryMeta")], ["🇺🇸 GME · GAMESTOP CORP-CLASS A", "현재가 $85.00 · 10주 · 평단 $100.00"]);
  goPage("buy");
  check("추가 매수 미리보기: 계획 입력 전 안내 (지금 평단과 함께)",
    txt("buyPreview"), "살 가격과 금액을 입력하면 새 평단이 나와요 (지금 평단 $100.00)");
  type("buyPrice", "80");
  type("buyAmount", "800");
  check("추가 매수 미리보기", txt("buyPreview"), "→ 새 평단 $90.00 · 본전까지 +5.88%");
  click(document.querySelector('.buy-preview [data-go="home"]'));
  check("'홈에서 자세히' → 홈", visiblePages(), ["home"]);
  check("계산되면 홈 안내는 숨김", isHidden(el("homeGuide")), true);
  check("새 평단 $90", txt("newAvg"), "$90.00");
  check("평단 변화 안내", txt("newAvgSub").includes("10.00% 낮아졌어요"), true);
  check("본전까지 +5.88%", txt("breakEven"), "+5.88%");
  check("물타기 후 수익률 -5.56%", txt("profitRate"), "-5.56%");
  check("손실은 파랑(loss)", el("profitRate").classList.contains("loss"), true);
  check("물타기 전 수익률 -15.00%", txt("profitRateBefore"), "-15.00%");
  check("평가 손익 -$100.00", txt("profitAmount"), "-$100.00");
  check("총 보유 수량 20주", txt("totalQty"), "20주");
  check("총 매입 금액 $1,800.00", txt("totalCost"), "$1,800.00");
  check("현재 평가 금액 $1,700.00", txt("totalValue"), "$1,700.00");
  check("매수 안내: 약 10주", txt("buyHint").includes("약 10주"), true);

  click(modeBtn("qty"));
  check("수량으로 입력: 수량 칸 보임", isHidden(el("buyQtyField")), false);
  type("buyQty", "10");
  check("수량 10주로도 새 평단 $90", txt("newAvg"), "$90.00");
  check("매수 금액 안내 $800.00", txt("buyHint").includes("$800.00"), true);
  click(modeBtn("amount"));
  check("금액으로 입력: 금액 칸 다시 보임", isHidden(el("buyAmountField")), false);

  // ----- 4. 쉼표 -----
  section("4. 숫자 칸 쉼표");
  type("buyAmount", "1080000");
  check("1080000 → 1,080,000", val("buyAmount"), "1,080,000");
  check("진짜 값은 숫자 1080000", getMoney("buyAmount"), 1080000);
  type("holdQty", "1234.5678");
  check("소수점도 유지: 1,234.5678", val("holdQty"), "1,234.5678");
  type("buyPrice", "a8b0$");
  check("문자와 $는 지워짐", val("buyPrice"), "80");
  type("buyAmount", "800");
  type("holdQty", "10");
  check("원래 값으로 되돌림 → 새 평단 $90", txt("newAvg"), "$90.00");

  // ----- 5. 달러 ↔ 원화 -----
  section("5. 달러 ↔ 원화 (환율 1,350)");
  click(currencyBtn("KRW"));
  check("요약 줄의 ₩ 버튼 선택됨", currencyBtn("KRW").classList.contains("active"), true);
  check("요약 줄도 원화로", txt("summaryMeta"), "현재가 114,750원 · 10주 · 평단 135,000원");
  check("원화 환율 안내", txt("currencyNote").includes("1 USD = 1,350원"), true);
  check("평단 칸 135,000원", val("holdAvg"), "135,000");
  check("현재 주가 칸 114,750원", val("currentPrice"), "114,750");
  check("매수 금액 칸 1,080,000원", val("buyAmount"), "1,080,000");
  check("단위가 모두 '원'", [...document.querySelectorAll(".unit-money")].every((u) => u.textContent === "원"), true);
  check("새 평단 121,500원", txt("newAvg"), "121,500원");
  check("수익률(%)은 그대로", txt("profitRate"), "-5.56%");
  check("매수 안내에 달러 금액도", txt("buyHint").includes("($800.00)"), true);
  type("holdAvg", "270000");
  check("원화로 입력 → 진짜 값 $200", getMoney("holdAvg"), 200);
  check("새 평단 (2000+800)÷20 = $140 = 189,000원", txt("newAvg"), "189,000원");
  click(currencyBtn("USD"));
  check("달러로 돌아오면 평단 칸 200", val("holdAvg"), "200");

  type("holdAvg", "123.45");
  for (let i = 0; i < 3; i++) {
    click(currencyBtn("KRW"));
    click(currencyBtn("USD"));
  }
  check("여러 번 바꿔도 반올림 오차 없음 (123.45)", val("holdAvg"), "123.45");
  type("holdAvg", "100");

  click(currencyBtn("KRW"));
  goPage("settings"); // 환율은 설정 페이지에 있어요
  type("fxRate", "1400");
  check("환율을 바꾸면 원화 칸도 새 환율로 (119,000)", val("currentPrice"), "119,000");
  check("달러 진짜 값은 그대로 85", getMoney("currentPrice"), 85);
  check("직접 입력 환율 안내", txt("fxHint").includes("직접 입력"), true);
  click(el("fxRefreshBtn"));
  await waitFor(() => val("fxRate") === "1,350");
  check("새로고침 → 자동 환율 1,350", val("fxRate"), "1,350");
  check("원화 칸도 다시 114,750", val("currentPrice"), "114,750");
  click(currencyBtn("USD"));

  // ----- 6. 시나리오 비교 -----
  section("6. 시나리오 비교");
  goPage("scenario");
  click(el("addScenarioBtn"));
  click(el("addScenarioBtn"));
  check("시나리오 2개: B, C", scenarioRows().map((r) => r.querySelector(".scenario-label").textContent), ["B", "C"]);
  const [rowB, rowC] = scenarioRows();
  type(scenarioInputs(rowB)[0], "70");
  type(scenarioInputs(rowB)[1], "500");
  type(scenarioInputs(rowC)[0], "60");
  type(scenarioInputs(rowC)[1], "1000");
  check("비교 카드 순서", compareCards().map(cardTitle), ["추가 매수 안 함", "A", "B", "C"]);
  check("새 평단: 100 / 90 / 87.50 / 75",
    compareCards().map((c) => c.querySelector(".compare-avg").textContent),
    ["$100.00", "$90.00", "$87.50", "$75.00"]);
  check("평단 최저는 C 하나", compareCards().filter((c) => c.classList.contains("best")).map(cardTitle), ["C"]);
  check("추가 매수 안 함 → 본전까지 +17.65%", cardLine(compareCards()[0], "본전까지"), "+17.65%");
  check("C → 본전 도달", cardLine(compareCards()[3], "본전까지"), "본전 도달");
  check("C → 추가 투입 $1,000.00", cardLine(compareCards()[3], "추가 투입"), "$1,000.00");
  check("시나리오가 있어도 가로 넘침 없음", noOverflow(), true);

  click(el("addScenarioBtn"));
  click(el("addScenarioBtn"));
  check("최대 4개 → 추가 버튼 잠김", el("addScenarioBtn").disabled, true);
  check("비어 있는 D는 입력 안내", compareCards()[4].querySelector(".compare-missing") !== null, true);
  click(rowB.querySelector(".scenario-delete"));
  check("B를 지우면 라벨이 당겨짐", scenarioRows().map((r) => r.querySelector(".scenario-label").textContent), ["B", "C", "D"]);
  check("새 B는 원래 C ($60)", scenarioInputs(scenarioRows()[0])[0].value, "60");
  check("추가 버튼 다시 열림", el("addScenarioBtn").disabled, false);

  click(currencyBtn("KRW"));
  const cardB = compareCards().find((c) => cardTitle(c) === "B");
  check("원화로 보기: B 평단 75 × 1,350 = 101,250원", cardB.querySelector(".compare-avg").textContent, "101,250원");
  click(currencyBtn("USD"));

  click(modeBtn("qty"));
  check("수량으로 입력: 시나리오도 수량 칸", isHidden(scenarioRows()[0].querySelector('[data-mode="qty"]')), false);
  click(modeBtn("amount"));

  scenarioRows().forEach((r) => click(r.querySelector(".scenario-delete")));
  check("모두 지우면 빈 안내", isHidden(el("compareEmpty")), false);

  // ----- 7. 저장 → 불러오기 + 메모 -----
  section("7. 저장 → 불러오기 + 메모");
  goPage("holdings");
  typeSearch("tsla"); pick("TSLA");
  await waitFor(() => val("currentPrice") === "250");
  check("저장 안 된 종목 → 메모 빈칸", val("holdMemo"), "");
  check("GME를 보다가 TSLA를 고르면 보유 현황 비움", [val("holdQty"), val("holdAvg")], ["", ""]);
  type("holdQty", "10");
  type("holdAvg", "100");
  type("holdMemo", "  실적 발표 후 다시 보기  ");
  click(el("saveHoldingBtn"));
  check("내 종목 1개", txt("savedCount"), "1");
  const item = () => document.querySelector("#savedList .saved-item");
  check("목록 정보", item().querySelector(".saved-meta").textContent, "TSLA · 10주 · 평단 $100.00");
  check("메모 미리보기", item().querySelector(".saved-memo").textContent, "📝 실적 발표 후 다시 보기");
  check("저장하면 메모 앞뒤 공백 정리", val("holdMemo"), "실적 발표 후 다시 보기");
  check("저장 직후 '바뀜' 안내 없음", el("memoHint").classList.contains("unsaved"), false);
  type("holdMemo", "바뀐 메모");
  check("메모를 고치면 '바뀜' 안내", el("memoHint").classList.contains("unsaved"), true);
  type("holdMemo", "실적 발표 후 다시 보기");
  check("되돌리면 안내 꺼짐", el("memoHint").classList.contains("unsaved"), false);

  click(currencyBtn("KRW"));
  type("holdAvg", "162000");
  click(el("saveHoldingBtn"));
  check("원화로 입력해 저장해도 달러로 저장 ($120)", loadHoldings()[0].avg, 120);
  check("같은 종목은 1개로 업데이트", txt("savedCount"), "1");
  click(currencyBtn("USD"));

  section("7-1. 시장을 바꾸면 숫자 칸 비우기");
  type("buyPrice", "80");
  type("buyAmount", "800");
  click(el("addScenarioBtn"));
  type(scenarioInputs(scenarioRows()[0])[0], "70");
  type(scenarioInputs(scenarioRows()[0])[1], "500");
  click(modeBtn("qty"));
  type("buyQty", "10");
  type(scenarioInputs(scenarioRows()[0])[2], "5");
  click(modeBtn("amount"));
  click(marketBtn("US"));
  check("같은 시장(미국)을 다시 누르면 그대로", [val("holdQty"), val("holdAvg"), val("buyPrice")], ["10", "120", "80"]);

  click(marketBtn("KR"));
  check("한국으로 바꾸면 숫자 칸 모두 빈칸",
    ["currentPrice", "holdQty", "holdAvg", "buyPrice", "buyAmount", "buyQty"].map(val), ["", "", "", "", "", ""]);
  check("진짜 값(달러)도 0", ["currentPrice", "holdAvg", "buyPrice", "buyAmount"].map(getMoney), [0, 0, 0, 0]);
  check("시나리오 줄은 남음", scenarioRows().length, 1);
  check("시나리오 칸(가격·금액·수량)도 빈칸", [...scenarioInputs(scenarioRows()[0])].map((i) => i.value), ["", "", ""]);
  check("결과는 —로", txt("newAvg"), "—");
  check("안내 토스트", txt("toast"), "시장을 바꿔서 입력한 숫자를 비웠어요");
  type("holdQty", "5");
  click(marketBtn("KR"));
  check("같은 시장(한국)을 다시 누르면 그대로", val("holdQty"), "5");
  click(marketBtn("US"));
  check("미국으로 돌아와도 비움", val("holdQty"), "");
  check("환율은 비우지 않음", val("fxRate"), "1,350");
  el("toast").textContent = "";
  click(marketBtn("KR"));
  check("빈 칸뿐이면 토스트 없음", txt("toast"), "");
  click(scenarioRows()[0].querySelector(".scenario-delete"));

  check("한국 주식: 검색칸 비움", val("stockSearch"), "");
  check("한국 주식: 메모 비움", val("holdMemo"), "");
  check("한국 주식: $/₩ 전환 숨김", isHidden(el("currencyToggle")), true);
  check("한국 주식: 원화 안내 없음", txt("currencyNote"), "");
  check("한국 주식: 환율 설정은 그대로 보임", isHidden(el("rateField")), false);
  check("한국 주식: 시세 버튼 숨김", isHidden(el("fetchPriceBtn")), true);
  check("한국 주식: 단위 '원'", [...document.querySelectorAll(".unit-money")].every((u) => u.textContent === "원"), true);
  const qc = fake.quoteCalls;
  typeSearch("삼성"); pick("005930");
  await flowSleep(50);
  check("한국 주식은 시세를 부르지 않음", fake.quoteCalls, qc);
  check("한국 주식 안내: 직접 입력", txt("priceHint").includes("직접 입력"), true);

  click(item().querySelector(".saved-info"));
  check("불러오기 → 미국 주식으로", marketBtn("US").classList.contains("active"), true);
  check("불러오기 → 종목 TSLA", val("stockSearch"), "TSLA");
  check("불러오기 → 수량 10", val("holdQty"), "10");
  check("불러오기 → 평단 120", val("holdAvg"), "120");
  check("불러오기 → 메모", val("holdMemo"), "실적 발표 후 다시 보기");
  await waitFor(() => val("currentPrice") === "250");
  check("불러오기 → 시세 자동", val("currentPrice"), "250");

  type("holdMemo", "");
  typeSearch("tsla"); pick("TSLA");
  check("검색에서 저장된 종목을 고르면 메모 채움", val("holdMemo"), "실적 발표 후 다시 보기");

  typeSearch("aapl"); pick("AAPL");
  type("holdQty", "1");
  type("holdAvg", "190");
  type("holdMemo", "<b>굵게</b>");
  click(el("saveHoldingBtn"));
  check("두 번째 종목 저장", txt("savedCount"), "2");
  const aaplItem = [...document.querySelectorAll("#savedList .saved-item")]
    .find((li) => li.textContent.includes("AAPL"));
  check("메모의 HTML 태그는 글자 그대로", aaplItem.querySelector(".saved-memo").textContent, "📝 <b>굵게</b>");
  check("HTML 태그가 실제로 만들어지지 않음", aaplItem.querySelector(".saved-memo b"), null);

  const realConfirm = window.confirm;
  window.confirm = () => true; // "삭제할까요?" 창에서 자동으로 "확인"
  click(aaplItem.querySelector(".saved-delete"));
  window.confirm = realConfirm;
  check("삭제 → 1개 남음", txt("savedCount"), "1");

  // 지금 저장된 종목: TSLA (메모 "실적 발표 후 다시 보기")
  section("7-3. 종목을 고를 때 메모");
  type("holdMemo", "먼저 쓴 메모");
  typeSearch("nvda"); pick("NVDA");
  check("직접 쓴 메모 + 저장 안 된 종목 → 메모 유지", val("holdMemo"), "먼저 쓴 메모");
  check("저장 안 된 종목이라 '바뀜' 안내 없음", el("memoHint").classList.contains("unsaved"), false);

  typeSearch("tsla"); pick("TSLA");
  check("저장된 종목(메모 있음) → 저장된 메모로", val("holdMemo"), "실적 발표 후 다시 보기");
  typeSearch("nvda"); pick("NVDA");
  check("불러온 메모 + 저장 안 된 종목 → 비움", val("holdMemo"), "");

  typeSearch("tsla"); pick("TSLA");
  type("holdMemo", "실적 발표 후 다시 보기 + 내가 덧붙임");
  typeSearch("nvda"); pick("NVDA");
  check("불러온 메모를 고쳤으면 → 직접 쓴 메모로 보고 유지", val("holdMemo"), "실적 발표 후 다시 보기 + 내가 덧붙임");

  type("holdQty", "1");
  type("holdAvg", "190");
  type("holdMemo", "엔비디아 메모");
  click(el("saveHoldingBtn"));
  check("NVDA 저장 (2개)", txt("savedCount"), "2");
  typeSearch("aapl"); pick("AAPL");
  check("저장 직후 메모는 '불러온 메모' → 저장 안 된 종목에서 비움", val("holdMemo"), "");

  typeSearch("nvda"); pick("NVDA");
  type("holdMemo", "");
  click(el("saveHoldingBtn")); // NVDA를 메모 없이 다시 저장
  type("holdMemo", "새 초안");
  typeSearch("nvda"); pick("NVDA");
  check("메모 없이 저장된 종목 → 직접 쓴 메모 유지", val("holdMemo"), "새 초안");
  check("저장된 메모(빈칸)와 달라서 '바뀜' 안내", el("memoHint").classList.contains("unsaved"), true);

  type("holdMemo", "");
  typeSearch("tsla"); pick("TSLA");
  click(marketBtn("KR"));
  check("시장을 바꾸면 메모 비움 (그대로)", val("holdMemo"), "");
  click(marketBtn("US"));

  // ----- 7-4. 즐겨찾기 -----
  section("7-4. 즐겨찾기 ⭐");
  const chipNames = () => [...document.querySelectorAll("#favChips .fav-chip")].map((c) => c.textContent);
  const chip = (name) => [...document.querySelectorAll("#favChips .fav-chip")].find((c) => c.textContent === name);
  check("처음엔 즐겨찾기 줄 숨김", isHidden(el("favChips")), true);
  check("종목을 고르기 전엔 ☆ 버튼 숨김", isHidden(el("selectedRow")), true);

  typeSearch("tsla"); pick("TSLA");
  check("종목을 고르면 ☆ 버튼 보임", [isHidden(el("selectedRow")), txt("favToggle")], [false, "☆"]);
  click(el("favToggle"));
  check("☆ 누르면 ★", [txt("favToggle"), el("favToggle").classList.contains("on")], ["★", true]);
  check("즐겨찾기 줄에 TSLA", chipNames(), ["TSLA"]);
  check("지금 고른 종목 버튼은 강조", chip("TSLA").classList.contains("active"), true);
  check("추가 안내 토스트", txt("toast"), "⭐ TSLA 즐겨찾기에 추가했어요");

  typeSearch("nvda"); pick("NVDA");
  check("다른 종목을 고르면 ☆", txt("favToggle"), "☆");
  check("TSLA 버튼 강조 꺼짐", chip("TSLA").classList.contains("active"), false);
  click(el("favToggle"));
  typeSearch("gme");
  await waitFor(() => suggestionTickers().includes("GME"));
  pick("GME");
  click(el("favToggle"));
  check("추가한 순서대로: TSLA, NVDA, GME", chipNames(), ["TSLA", "NVDA", "GME"]);

  typeSearch("a");
  check("검색어를 고치면 ☆ 버튼은 숨기고 즐겨찾기 줄은 그대로", [isHidden(el("selectedRow")), isHidden(el("favChips"))], [true, false]);
  el("stockSearch").blur();

  click(chip("TSLA"));
  check("즐겨찾기 버튼으로 고르기 → 검색칸 TSLA", val("stockSearch"), "TSLA");
  check("한글명까지 표시", txt("selectedStock").includes("Tesla · 테슬라"), true);
  check("고른 종목은 ★", txt("favToggle"), "★");
  check("저장된 종목이면 메모도 채움", val("holdMemo"), "실적 발표 후 다시 보기");
  await waitFor(() => val("currentPrice") === "250");
  check("시세 자동 불러오기", val("currentPrice"), "250");
  click(chip("GME"));
  await waitFor(() => val("currentPrice") === "25");
  check("내장 목록에 없는 GME도 이름과 시세", [txt("selectedStock").includes("GAMESTOP"), val("currentPrice")], [true, "25"]);

  click(marketBtn("KR"));
  check("한국 주식: 미국 즐겨찾기는 안 보임", isHidden(el("favChips")), true);
  typeSearch("삼성"); pick("005930");
  click(el("favToggle"));
  check("한국 즐겨찾기는 종목명으로", chipNames(), ["삼성전자"]);
  check("한국 추가 토스트", txt("toast"), "⭐ 삼성전자 즐겨찾기에 추가했어요");
  typeSearch("x");
  el("stockSearch").blur();
  const qc2 = fake.quoteCalls;
  click(chip("삼성전자"));
  await flowSleep(50);
  check("한국 즐겨찾기 고르기 → 코드 005930, 시세는 부르지 않음", [val("stockSearch"), fake.quoteCalls], ["005930", qc2]);

  click(marketBtn("US"));
  check("미국으로 돌아오면 미국 즐겨찾기", chipNames(), ["TSLA", "NVDA", "GME"]);
  click(chip("NVDA"));
  click(el("favToggle"));
  check("★ 다시 누르면 빠짐", [txt("favToggle"), chipNames()], ["☆", ["TSLA", "GME"]]);
  check("빼기 토스트", txt("toast"), "NVDA 즐겨찾기에서 뺐어요");
  check("저장됨: 미국 2 + 한국 1", loadFavorites().map((f) => f.id), ["US:TSLA", "US:GME", "KR:005930"]);
  check("내 종목 목록과는 따로 (그대로 2개)", txt("savedCount"), "2");
  check("즐겨찾기가 있어도 가로 넘침 없음", noOverflow(), true);

  section("7-12. 즐겨찾기 편집 (◀ ▶ ✕)");
  // 지금: 미국 NVDA를 고른 상태(즐겨찾기 아님), 즐겨찾기 미국 TSLA, GME / 한국 삼성전자
  const editBtn = () => el("favEditBtn");
  const editNames = () => [...document.querySelectorAll("#favChips .fav-edit-name")].map((n) => n.textContent);
  const editItem = (name) => [...document.querySelectorAll("#favChips .fav-edit-item")]
    .find((i) => i.querySelector(".fav-edit-name").textContent === name);
  const editBtnOf = (name, cls) => editItem(name).querySelector("." + cls);
  check("즐겨찾기 줄 끝에 '✎ 편집' 버튼", txt("favEditBtn"), "✎ 편집");
  click(el("favToggle")); // NVDA 다시 추가 → TSLA, GME, NVDA
  click(editBtn());
  check("편집을 누르면 ◀ 이름 ▶ ✕ 모양", [editNames(), chipNames()], [["TSLA", "GME", "NVDA"], []]);
  check("편집 버튼은 '완료'", [txt("favEditBtn"), el("favChips").classList.contains("editing")], ["완료", true]);
  check("맨 앞 ◀, 맨 뒤 ▶는 못 누름",
    [editBtnOf("TSLA", "fav-move-prev").disabled, editBtnOf("TSLA", "fav-move-next").disabled,
     editBtnOf("NVDA", "fav-move-prev").disabled, editBtnOf("NVDA", "fav-move-next").disabled],
    [true, false, false, true]);
  check("편집 중에도 가로 넘침 없음", noOverflow(), true);

  click(editBtnOf("TSLA", "fav-move-next"));
  check("TSLA ▶ → GME, TSLA, NVDA", editNames(), ["GME", "TSLA", "NVDA"]);
  check("옮긴 뒤에도 같은 ▶ 버튼에 포커스 (계속 누를 수 있게)",
    [document.activeElement.dataset.ticker, document.activeElement.classList.contains("fav-move-next")], ["TSLA", true]);
  check("저장 순서도 바뀜, 한국은 제자리", loadFavorites().map((f) => f.id), ["US:GME", "US:TSLA", "KR:005930", "US:NVDA"]);
  click(editBtnOf("NVDA", "fav-move-prev"));
  check("NVDA ◀ → GME, NVDA, TSLA", editNames(), ["GME", "NVDA", "TSLA"]);

  const searchBefore = val("stockSearch");
  click(editItem("GME").querySelector(".fav-edit-name"));
  check("편집 중에 이름을 눌러도 종목이 바뀌지 않음", val("stockSearch"), searchBefore);

  click(editBtnOf("NVDA", "fav-remove"));
  check("✕ → 빠짐, 편집은 계속", [editNames(), txt("favEditBtn")], [["GME", "TSLA"], "완료"]);
  check("빼기 토스트", txt("toast"), "NVDA 즐겨찾기에서 뺐어요");
  check("고른 종목(NVDA)의 ★도 ☆로", txt("favToggle"), "☆");
  click(editBtnOf("TSLA", "fav-move-prev")); // 원래 순서(TSLA, GME)로 되돌려요
  click(editBtn());
  check("완료 → 원래 버튼 줄, 바뀐 순서 그대로", [chipNames(), editNames(), txt("favEditBtn")], [["TSLA", "GME"], [], "✎ 편집"]);
  check("완료 후 버튼을 누르면 다시 종목 고르기", (click(chip("GME")), val("stockSearch")), "GME");

  // 마지막 하나를 빼면 줄이 사라지고 편집도 끝나요 (한국에서 확인)
  click(marketBtn("KR"));
  click(chip("삼성전자"));
  click(editBtn());
  click(editBtnOf("삼성전자", "fav-remove"));
  check("다 빼면 즐겨찾기 줄 숨김", isHidden(el("favChips")), true);
  click(el("favToggle")); // 삼성전자 다시 추가
  check("다시 추가하면 편집이 아닌 보통 버튼 줄", [chipNames(), txt("favEditBtn")], [["삼성전자"], "✎ 편집"]);
  click(marketBtn("US"));
  check("저장: 미국 2 + 한국 1 (7-4 끝과 같음)", loadFavorites().map((f) => f.id), ["US:TSLA", "US:GME", "KR:005930"]);
  typeSearch("nvda"); pick("NVDA"); // 7-4 끝과 같은 상태로

  // 지금 저장된 종목: TSLA (10주, 평단 $120), NVDA (1주, 평단 $190)
  section("7-5+. 다른 종목을 고르면 보유 현황 바꾸기");
  goPage("holdings");
  typeSearch("tsla"); pick("TSLA");
  check("저장된 TSLA → 저장된 수량·평단", [val("holdQty"), val("holdAvg")], ["10", "120"]);
  check("불러왔다는 안내", txt("toast"), "저장된 TSLA 보유 현황을 불러왔어요");
  type("holdQty", "15");
  typeSearch("tsla"); pick("TSLA");
  check("같은 종목을 다시 고르면 고치던 값 그대로", val("holdQty"), "15");
  typeSearch("nvda"); pick("NVDA");
  check("TSLA를 보다가 저장된 NVDA → NVDA 값으로", [val("holdQty"), val("holdAvg")], ["1", "190"]);
  check("요약 줄도 NVDA 값", txt("summaryMeta").includes("1주 · 평단 $190.00"), true);
  typeSearch("aapl"); pick("AAPL");
  check("저장 안 된 AAPL → 보유 현황 비움", [val("holdQty"), val("holdAvg")], ["", ""]);
  check("결과도 다시 —", txt("newAvg"), "—");
  type("holdQty", "3");
  click(chip("TSLA"));
  check("즐겨찾기 버튼으로 골라도 같은 규칙 (저장된 TSLA)", [val("holdQty"), val("holdAvg")], ["10", "120"]);
  click(chip("GME"));
  check("즐겨찾기 GME (저장 안 됨) → 비움", [val("holdQty"), val("holdAvg")], ["", ""]);

  // 현재 주가, 추가 매수 계획, 시나리오도 비워요
  typeSearch("tsla"); pick("TSLA");
  await waitFor(() => val("currentPrice") === "250");
  type("buyPrice", "80");
  type("buyAmount", "800");
  click(modeBtn("qty")); type("buyQty", "4"); click(modeBtn("amount"));
  click(el("addScenarioBtn"));
  type(scenarioInputs(scenarioRows()[0])[0], "70");
  type(scenarioInputs(scenarioRows()[0])[1], "500");
  localStorage.setItem("watertaki.finnhubKey", ""); // 키가 없으면 새 시세가 안 들어와요. 그래도 비워져야 해요
  typeSearch("nvda"); pick("NVDA");
  check("다른 종목 → 현재 주가 비움 (키가 없어도)", val("currentPrice"), "");
  check("다른 종목 → 추가 매수 가격·금액·수량 비움", [val("buyPrice"), val("buyAmount"), val("buyQty")], ["", "", ""]);
  check("다른 종목 → 시나리오 값 비움 (줄은 남음)",
    [scenarioRows().length, ...[...scenarioInputs(scenarioRows()[0])].map((i) => i.value)], [1, "", "", ""]);
  check("저장된 NVDA 보유 현황은 채움", [val("holdQty"), val("holdAvg")], ["1", "190"]);
  check("환율은 그대로", val("fxRate"), "1,350");
  type("buyPrice", "60");
  typeSearch("nvda"); pick("NVDA");
  check("같은 종목을 다시 고르면 계획 그대로", val("buyPrice"), "60");
  localStorage.setItem("watertaki.finnhubKey", "FAKE-TEST-KEY");

  const tslaItem = [...document.querySelectorAll("#savedList .saved-item")].find((li) => li.textContent.includes("TSLA"));
  click(tslaItem.querySelector(".saved-info"));
  check("내 종목 목록에서 다른 종목 불러오기 → 계획 비움", val("buyPrice"), "");
  check("불러온 TSLA 보유 현황", [val("holdQty"), val("holdAvg")], ["10", "120"]);
  await waitFor(() => val("currentPrice") === "250");
  click(scenarioRows()[0].querySelector(".scenario-delete"));

  click(marketBtn("KR"));
  type("holdQty", "7");
  typeSearch("삼성"); pick("005930");
  check("종목을 고르기 전에 입력해 둔 값은 그대로", val("holdQty"), "7");
  click(marketBtn("US"));
  typeSearch("tsla"); pick("TSLA");

  // 지금: TSLA 고름. 저장된 종목: TSLA (10주, $120), NVDA (1주, $190)
  section("7-8. 직접 친 티커도 종목 전환 규칙");
  type("holdQty", "15");
  typeSearch("nvda");
  check("치는 중에는 아직 그대로", val("holdQty"), "15");
  el("stockSearch").blur(); // 목록에서 고르지 않고 칸을 벗어나요
  check("직접 친 저장된 NVDA → 저장된 수량·평단", [val("holdQty"), val("holdAvg")], ["1", "190"]);
  check("직접 쳐도 선택 표시 + 대문자 티커", [txt("selectedStock").includes("(NVDA)"), val("stockSearch")], [true, "NVDA"]);
  type("holdQty", "2");
  typeSearch("NVDA"); el("stockSearch").blur();
  check("같은 종목을 다시 치면 고치던 값 그대로", val("holdQty"), "2");
  typeSearch("zzzz"); el("stockSearch").blur();
  check("목록에 없는 티커 → 보유 현황 비움", [val("holdQty"), val("holdAvg")], ["", ""]);
  check("목록에 없는 티커도 선택 표시 (이름 = 티커)", txt("selectedStock"), "✓ ZZZZ (ZZZZ)");
  check("목록에 없는 티커도 ☆ 버튼", isHidden(el("selectedRow")), false);
  type("holdQty", "4");
  typeSearch("qqqqq");
  check("목록에 없으면 '그대로 입력' 안내", el("suggestions").textContent.includes("그대로 입력"), true);
  el("stockSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  check("목록 없이 Enter → 종목으로 정함", [txt("selectedStock").includes("(QQQQQ)"), val("holdQty")], [true, ""]);
  const qc3 = fake.quoteCalls;
  el("stockSearch").blur();
  check("Enter 뒤 칸을 벗어나도 다시 처리하지 않음", fake.quoteCalls, qc3);
  typeSearch("tsla"); el("stockSearch").blur();
  await waitFor(() => val("currentPrice") === "250");
  check("직접 친 tsla → 저장값 + 시세 자동", [val("holdQty"), val("holdAvg"), val("currentPrice")], ["10", "120", "250"]);
  click(marketBtn("KR"));
  type("holdQty", "7");
  typeSearch("삼성전자"); el("stockSearch").blur();
  check("한국: 종목명을 정확히 치면 그 종목 (코드)", val("stockSearch"), "005930");
  check("종목을 고르기 전에 입력해 둔 값은 그대로 (직접 쳐도)", val("holdQty"), "7");
  typeSearch(""); el("stockSearch").blur();
  check("빈칸으로 벗어나면 아무 일 없음", [val("holdQty"), isHidden(el("selectedRow"))], ["7", true]);
  click(marketBtn("US"));

  section("7-9. 내 종목 목록도 달러/원화로");
  goPage("holdings");
  const savedMeta = (ticker) => [...document.querySelectorAll("#savedList .saved-meta")]
    .map((m) => m.textContent).find((t) => t.startsWith(ticker + " "));
  type("fxRate", "1350");
  click(currencyBtn("USD"));
  check("달러로 보기 → 목록도 달러", savedMeta("TSLA"), "TSLA · 10주 · 평단 $120.00");
  click(currencyBtn("KRW"));
  check("원화로 보기 → 목록도 원화 + 저장된 달러", savedMeta("TSLA"), "TSLA · 10주 · 평단 162,000원 ($120.00)");
  check("다른 미국 종목도 원화", savedMeta("NVDA"), "NVDA · 1주 · 평단 256,500원 ($190.00)");
  type("fxRate", "1400");
  check("환율을 바꾸면 목록도 새 환율로", savedMeta("TSLA"), "TSLA · 10주 · 평단 168,000원 ($120.00)");
  check("목록 평단이 원화여도 저장값은 달러 그대로", loadHoldings().find((h) => h.ticker === "TSLA").avg, 120);
  check("원화 목록에서도 가로 넘침 없음", noOverflow(), true);
  type("fxRate", "");
  check("환율이 없으면 달러로", savedMeta("TSLA"), "TSLA · 10주 · 평단 $120.00");
  type("fxRate", "1350");
  click(marketBtn("KR"));
  check("한국 시장을 보는 중에도 미국 종목은 고른 통화(원화)", savedMeta("TSLA"), "TSLA · 10주 · 평단 162,000원 ($120.00)");
  typeSearch("삼성"); pick("005930");
  type("holdQty", "2");
  type("holdAvg", "70000");
  click(el("saveHoldingBtn"));
  check("한국 종목은 원화 그대로 (달러 없음)", savedMeta("005930"), "005930 · 2주 · 평단 70,000원");
  click(marketBtn("US"));
  click(currencyBtn("USD"));
  check("달러로 돌아오면 목록도 달러", savedMeta("TSLA"), "TSLA · 10주 · 평단 $120.00");

  // 지금 저장된 종목: TSLA (10주, $120), NVDA (1주, $190), 005930. 모두 계획 없이 저장됨
  section("7-10. 추가 매수 계획을 종목별로 저장");
  const planHint = () => [txt("planHintBuy"), el("planHintBuy").classList.contains("warn")];
  const scenarioValues = () => scenarioRows().map((r) => [...scenarioInputs(r)].map((i) => i.value));
  typeSearch("tsla"); pick("TSLA");
  goPage("buy");
  check("계획이 비어 있으면 안내 없음", planHint(), ["", false]);
  type("buyPrice", "80");
  type("buyAmount", "800");
  check("저장된 종목의 계획을 고치면 주황 안내", planHint(),
    ["계획이 바뀌었어요. 내 종목 페이지에서 '내 종목으로 저장'을 눌러야 저장돼요", true]);
  goPage("scenario");
  click(el("addScenarioBtn"));
  type(scenarioInputs(scenarioRows()[0])[0], "70");
  type(scenarioInputs(scenarioRows()[0])[1], "500");
  check("시나리오 페이지에도 같은 안내", txt("planHintScenario"), txt("planHintBuy"));
  goPage("holdings");
  click(el("saveHoldingBtn"));
  check("저장 안내에 '계획 포함'", txt("toast"), "저장된 내용을 업데이트했어요 (추가 매수 계획 포함)");
  check("계획 + 시나리오가 달러로 저장됨", findHolding("US", "TSLA").plan,
    { mode: "amount", buyPrice: 80, buyAmount: 800, buyQty: 0, scenarios: [{ price: 70, amount: 500, qty: 0 }] });
  check("저장하면 ✓ 안내", planHint(), ["✓ 내 종목에 저장된 계획이에요", false]);

  typeSearch("nvda"); pick("NVDA");
  click(el("addScenarioBtn")); click(el("addScenarioBtn"));
  check("계획 없는 NVDA → 계획 비움, 시나리오 줄은 남음 (+2줄)", [val("buyPrice"), scenarioRows().length], ["", 3]);
  check("계획 없이 저장된 NVDA는 안내 없음", planHint(), ["", false]);
  typeSearch("tsla"); pick("TSLA");
  check("TSLA로 돌아오면 저장된 계획", [val("buyPrice"), val("buyAmount")], ["80", "800"]);
  check("시나리오도 저장된 대로 (3줄 → 1줄)", scenarioValues(), [["70", "500", ""]]);
  check("시나리오 라벨은 B", scenarioRows()[0].querySelector(".scenario-label").textContent, "B");
  check("불러왔다는 안내에 계획도", txt("toast"), "저장된 TSLA 보유 현황과 추가 매수 계획을 불러왔어요");
  check("불러올 때 시나리오 칸으로 커서가 가지 않음 (휴대폰 키보드)", el("scenarioList").contains(document.activeElement), false);
  check("불러온 계획으로 비교 카드 (A, B)",
    [...document.querySelectorAll("#compareGrid .compare-title")].map((t) => t.textContent), ["추가 매수 안 함", "A", "B"]);
  check("불러온 직후는 ✓ 안내", planHint(), ["✓ 내 종목에 저장된 계획이에요", false]);

  // 수량으로 입력한 계획
  click(modeBtn("qty"));
  type("buyQty", "4");
  click(el("saveHoldingBtn"));
  typeSearch("nvda"); pick("NVDA");
  click(modeBtn("amount"));
  typeSearch("tsla"); pick("TSLA");
  check("'수량으로' 방식도 돌아옴", [modeBtn("qty").classList.contains("active"), val("buyQty")], [true, "4"]);
  check("수량 방식이면 시나리오도 수량 칸", isHidden(scenarioInputs(scenarioRows()[0])[2].closest(".scenario-field")), false);

  // 내 종목 목록에서 불러오기
  typeSearch("nvda"); pick("NVDA");
  const tslaRow = [...document.querySelectorAll("#savedList .saved-item")].find((li) => li.textContent.includes("TSLA"));
  click(tslaRow.querySelector(".saved-info"));
  check("목록에서 불러와도 계획", [val("buyPrice"), val("buyQty"), scenarioRows().length], ["80", "4", 1]);
  click(currencyBtn("KRW"));
  check("원화로 보면 계획도 원화 (80 × 1,350)", val("buyPrice"), "108,000");
  check("원화로 봐도 저장된 계획과 같음 (✓)", planHint()[0], "✓ 내 종목에 저장된 계획이에요");
  click(currencyBtn("USD"));
  click(modeBtn("amount"));
  check("방식만 바꿔도 '바뀜' 안내", planHint()[1], true);
  click(modeBtn("qty"));

  // 저장 안 된 종목
  typeSearch("aapl"); pick("AAPL");
  check("저장 안 된 AAPL → 계획 비움", [val("buyPrice"), val("buyQty")], ["", ""]);
  type("buyPrice", "150");
  check("저장 안 된 종목에 계획을 쓰면 저장 안내", planHint(),
    ["'내 종목'에 저장하면 이 계획(시나리오 포함)도 함께 저장돼요", false]);
  goPage("buy");
  check("계획 안내가 있어도 가로 넘침 없음", noOverflow(), true);
  click(scenarioRows()[0].querySelector(".scenario-delete"));
  click(modeBtn("amount"));
  typeSearch("tsla"); pick("TSLA"); // 다음 단계(시세 버튼)를 위해 종목을 골라 둬요

  section("7-5. 페이지를 옮겨도 값 유지 + 설정으로 이동");
  goPage("holdings");
  const before = [val("stockSearch"), val("holdQty"), val("holdAvg"), val("currentPrice")];
  for (const name of ["home", "buy", "scenario", "settings", "holdings"]) goPage(name);
  check("페이지를 돌고 와도 입력값 그대로", [val("stockSearch"), val("holdQty"), val("holdAvg"), val("currentPrice")], before);
  await waitFor(() => !el("fetchPriceBtn").disabled); // 앞에서 부른 시세가 끝날 때까지
  localStorage.setItem("watertaki.finnhubKey", ""); // 키가 없을 때
  click(el("fetchPriceBtn"));
  check("키 없이 '시세 불러오기' → 설정 페이지로", visiblePages(), ["settings"]);
  check("메뉴도 설정이 선택됨", navItem("settings").classList.contains("active"), true);
  check("코드로 옮긴 설정 페이지도 기억", localStorage.getItem("watertaki.lastPage"), "settings");
  localStorage.setItem("watertaki.finnhubKey", "FAKE-TEST-KEY");
  for (const name of ["home", "holdings", "buy", "scenario", "settings"]) {
    goPage(name);
    check(`'${name}' 페이지 가로 넘침 없음`, noOverflow(), true);
  }

  section("7-11. 아주 작은 손익은 -$0.00 대신 $0.00");
  goPage("holdings");
  await waitFor(() => !el("fetchPriceBtn").disabled);
  type("buyPrice", ""); // 앞에서 불러온 TSLA 계획을 비워서 보유분만 계산해요
  type("buyAmount", "");
  type("buyQty", "");
  type("currentPrice", "10");
  type("holdQty", "3");
  type("holdAvg", "10.001"); // 평가 손익 = 30 − 30.003 = −$0.003
  check("−$0.003 → $0.00 (부호 없음)", txt("profitAmount"), "$0.00");
  check("−$0.003 → 색 없음", el("profitAmount").className.includes("loss"), false);
  click(currencyBtn("KRW"));
  check("원화로 보면 −4.05원 → -4원", txt("profitAmount"), "-4원");
  check("원화 -4원은 파랑(loss)", el("profitAmount").classList.contains("loss"), true);
  click(currencyBtn("USD"));
  type("holdAvg", "9.999"); // +$0.003
  check("+$0.003 → $0.00 (부호 없음)", txt("profitAmount"), "$0.00");
  check("+$0.003 → 색 없음", el("profitAmount").className.includes("profit"), false);
  click(currencyBtn("KRW"));
  check("원화로 보면 +4원, 빨강(profit)", [txt("profitAmount"), el("profitAmount").classList.contains("profit")], ["+4원", true]);
  click(currencyBtn("USD"));
  type("holdAvg", "10");
  check("딱 본전이면 $0.00", txt("profitAmount"), "$0.00");
  type("holdAvg", "10.01"); // −$0.03는 그대로 보여요
  check("−$0.03은 그대로 -$0.03, 파랑", [txt("profitAmount"), el("profitAmount").classList.contains("loss")], ["-$0.03", true]);

  section("7단계 마무리. 설정의 앱 정보 카드");
  goPage("settings");
  const aboutLinks = () => [...el("aboutCard").querySelectorAll(".link-btn")];
  check("설정 페이지에 앱 정보 카드", [isHidden(el("aboutCard")), txt("aboutCard").startsWith("앱 정보")], [false, true]);
  check("사용 순서 5단계, 페이지 버튼 5개",
    [el("aboutCard").querySelectorAll(".guide-steps li").length, aboutLinks().map((b) => b.dataset.go)],
    [5, ["holdings", "buy", "home", "scenario", "holdings"]]);
  check("계산 공식 3개", [...el("aboutCard").querySelectorAll("dt")].map((d) => d.textContent),
    ["새 평단", "수익률", "본전까지 필요한 상승률"]);
  check("투자 유의 문구", txt("aboutCard").includes("투자 권유가 아니에요"), true);
  check("앱 정보가 있어도 가로 넘침 없음", noOverflow(), true);
  click(aboutLinks()[3]);
  check("'시나리오' 글자 버튼 → 시나리오 페이지", [visiblePages(), navItem("scenario").classList.contains("active")], [["scenario"], true]);
  goPage("settings");
  click(aboutLinks()[0]);
  check("'내 종목' 글자 버튼 → 내 종목 페이지", visiblePages(), ["holdings"]);

  section("8. 마지막 확인");
  check("끝까지 가로 넘침 없음", noOverflow(), true);
}

// ---------------------------------------------------------
// 5. 실행 + 결과 보여주기
// ---------------------------------------------------------

/** 결과를 화면 맨 위에 붙여요 (index.html#flowtest를 직접 열었을 때 보려고) */
function showFlowPanel() {
  const panel = document.createElement("div");
  panel.style.cssText =
    "margin:12px;padding:12px 16px;border-radius:12px;font-size:14px;line-height:1.6;" +
    `background:${flowFail ? "#fff0f1" : "#ecfaf1"};color:#191f28`;
  const title = document.createElement("strong");
  title.textContent = `🧪 통합 테스트: ${flowPass}개 통과, ${flowFail}개 실패 (화면 폭 ${window.innerWidth}px)`;
  panel.appendChild(title);
  flowLines.filter((l) => l.ok === false).forEach((l) => {
    const p = document.createElement("div");
    p.style.color = "#f04452";
    p.textContent = `❌ ${l.name} (${l.detail})`;
    panel.appendChild(p);
  });
  document.body.prepend(panel);
}

window.addEventListener("load", async () => {
  try {
    await runFlow();
  } catch (err) {
    flowFail++;
    flowLines.push({ name: "테스트가 중간에 멈췄어요", ok: false, detail: err.message });
  } finally {
    flowRestoreStorage(); // 실제 데이터 되돌리기
  }
  showFlowPanel();
  // tests/flow.html 안에서 열렸으면 결과를 바깥 페이지로 보내요
  if (window.parent !== window) {
    window.parent.postMessage(
      { type: "flowtest", width: window.innerWidth, pass: flowPass, fail: flowFail, lines: flowLines }, "*");
  }
});
