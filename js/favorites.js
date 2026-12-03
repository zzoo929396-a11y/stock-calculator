// =========================================================
// favorites.js — 즐겨찾기 화면 (7-4, 7-12)
// ☆/★ 버튼, 즐겨찾기 버튼 줄, 편집(◀ ▶ ✕). 저장은 storage.js가 해요
// app.js에서 나눴어요 (7단계 마무리).
// =========================================================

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
