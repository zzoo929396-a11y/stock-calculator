// =========================================================
// money.js — 환율과 달러/원화
// 적용 환율, 금액 입력칸의 진짜 값(달러), 금액 표시 통화
// app.js에서 나눴어요 (7단계 마무리).
// =========================================================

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
