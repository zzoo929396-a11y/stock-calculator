// =========================================================
// holdings.js — 내 종목 저장 / 불러오기 / 삭제
// 저장공간(localStorage) 다루기는 storage.js가 해요
// app.js에서 나눴어요 (7단계 마무리).
// =========================================================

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
