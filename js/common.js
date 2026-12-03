// =========================================================
// common.js — 여러 파일이 함께 쓰는 공통 도구
// 앱 상태(state), $(id), 숫자·금액 표시, 토스트 알림
// app.js에서 나눴어요 (7단계 마무리). 함수를 만들기만 하고 실행은 app.js가 해요.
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
