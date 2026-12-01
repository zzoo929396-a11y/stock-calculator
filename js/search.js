// =========================================================
// 종목 검색 + 자동완성
// =========================================================

/**
 * 검색어에 맞는 종목을 찾아서 "잘 맞는 순서"로 돌려줘요.
 *
 * 점수(작을수록 위에 표시):
 *   0: 티커가 정확히 일치        (T → AT&T의 티커 "T")
 *   1: 티커가 검색어로 시작       (T → TSLA, TSM ...)
 *   2: 이름이 검색어로 시작       (테 → 테슬라)
 *   3: 이름 중간에 검색어 포함    (슬라 → 테슬라)
 * 점수가 같으면 stocks.js에 적힌 순서(인기 순)를 유지해요.
 */
function searchStocks(query, market, limit = 8) {
  const q = query.trim().toLowerCase();
  if (q === "") return [];

  const results = [];

  for (const stock of STOCKS[market]) {
    const ticker = stock.ticker.toLowerCase();
    const name = stock.name.toLowerCase();
    const nameKo = (stock.nameKo || "").toLowerCase(); // 한국 주식은 nameKo가 없어서 빈 문자열

    let score = -1; // -1 = 일치하지 않음
    if (ticker === q) score = 0;
    else if (ticker.startsWith(q)) score = 1;
    else if (name.startsWith(q) || nameKo.startsWith(q)) score = 2;
    else if (name.includes(q) || nameKo.includes(q)) score = 3;

    if (score >= 0) results.push({ stock, score });
  }

  // 점수 순으로 정렬 (sort는 점수가 같으면 원래 순서를 유지해요)
  results.sort((a, b) => a.score - b.score);

  return results.slice(0, limit).map((r) => r.stock);
}

/**
 * 종목 이름을 화면용 문자열로 만들어요.
 * 미국: "Tesla · 테슬라" / 한국: "삼성전자"
 */
function stockDisplayName(stock) {
  return stock.nameKo ? `${stock.name} · ${stock.nameKo}` : stock.name;
}

/**
 * 입력칸에 자동완성 드롭다운을 붙여요.
 *  - input: 검색 입력칸
 *  - listEl: 결과를 보여줄 <ul>
 *  - getMarket: 현재 시장("US"/"KR")을 알려주는 함수
 *  - onSelect: 종목을 골랐을 때 실행할 함수
 *  - fetchMore (선택): 내장 목록 밖에서 종목을 더 찾아오는 함수.
 *      fetchMore(검색어) → Promise<[{ ticker, name }]>, 지금 쓸 수 없으면 null을 돌려줘요.
 *      내장 목록 결과를 먼저 보여주고, 더 찾은 결과는 도착하면 아래에 덧붙여요.
 */
const MORE_SEARCH_DELAY = 400; // 입력을 멈추고 이만큼(밀리초) 지나야 더 찾기 요청 (요청 횟수 아끼기)
const MORE_SEARCH_MAX = 8;     // 더 찾은 결과는 최대 이만큼만 덧붙여요

function setupAutocomplete({ input, listEl, getMarket, onSelect, fetchMore }) {
  let items = [];      // 현재 보이는 검색 결과
  let activeIndex = -1; // 키보드로 고른 위치 (-1 = 선택 없음)
  let loading = false;  // 더 찾는 중인지
  let moreTimer = null; // 입력을 멈췄는지 기다리는 타이머
  let moreRequestNo = 0; // 요청 번호. 늦게 도착한 이전 검색어의 결과는 무시하려고 써요
  const moreCache = new Map(); // 검색어 → 더 찾은 결과. 같은 검색어는 다시 요청하지 않아요

  /** 기다리거나 진행 중인 "더 찾기"를 취소해요 */
  function cancelMore() {
    clearTimeout(moreTimer);
    moreRequestNo++;
    loading = false;
  }

  function close() {
    cancelMore();
    listEl.hidden = true;
    activeIndex = -1;
  }

  /** 하단 안내 한 줄 (결과 없음, 찾는 중 등) */
  function addNote(text) {
    const li = document.createElement("li");
    li.className = "suggestion-empty";
    li.textContent = text;
    listEl.appendChild(li);
  }

  function render() {
    listEl.innerHTML = ""; // 이전 결과 지우기

    if (items.length === 0) {
      addNote(loading
        ? "전체 미국 종목에서 찾는 중이에요…"
        : "목록에 없는 종목이에요. 그대로 입력해서 사용해도 돼요.");
      listEl.hidden = false;
      return;
    }

    items.forEach((stock, i) => {
      const li = document.createElement("li");
      li.className = "suggestion" + (i === activeIndex ? " active" : "");

      const ticker = document.createElement("span");
      ticker.className = "suggestion-ticker";
      ticker.textContent = stock.ticker;

      const name = document.createElement("span");
      name.className = "suggestion-name";
      name.textContent = stockDisplayName(stock);

      li.append(ticker, name);

      // click 대신 mousedown을 쓰는 이유:
      // click은 입력칸의 blur(포커스 잃음)보다 늦게 일어나서, 목록이 먼저 닫혀버려요.
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        choose(i);
      });

      listEl.appendChild(li);

      // 키보드로 고른 항목이 목록 밖에 있으면 보이도록 스크롤
      if (i === activeIndex) li.scrollIntoView({ block: "nearest" });
    });

    if (loading) addNote("전체 미국 종목에서 더 찾는 중이에요…");
    listEl.hidden = false;
  }

  /** 더 찾은 결과를 목록 아래에 덧붙여요 (이미 있는 티커는 빼고) */
  function appendMore(more) {
    const have = new Set(items.map((s) => s.ticker));
    const extra = more.filter((s) => !have.has(s.ticker)).slice(0, MORE_SEARCH_MAX);
    items = items.concat(extra);
  }

  /**
   * 내장 목록 밖에서 더 찾기.
   * 같은 검색어를 전에 찾았으면 기억해 둔 결과를 바로 쓰고,
   * 아니면 입력을 멈출 때까지 기다렸다가 한 번만 요청해요.
   */
  function searchMore(query) {
    cancelMore();
    const q = query.trim();
    if (!fetchMore || q === "") return;

    const key = `${getMarket()}:${q.toLowerCase()}`;
    if (moreCache.has(key)) {
      appendMore(moreCache.get(key));
      return;
    }

    const myNo = moreRequestNo;
    moreTimer = setTimeout(async () => {
      const promise = fetchMore(q);
      if (!promise) return; // 지금은 더 찾을 수 없음 (한국 주식, API 키 없음 등)

      loading = true;
      if (!listEl.hidden) render();
      try {
        const more = await promise;
        if (myNo !== moreRequestNo) return; // 그새 검색어가 바뀌었으면 버려요
        moreCache.set(key, more);
        appendMore(more);
      } catch {
        if (myNo !== moreRequestNo) return;
        // 실패하면 조용히 내장 목록 결과만 보여줘요
      }
      loading = false;
      if (!listEl.hidden) render(); // 목록이 닫혀 있으면 다시 열지 않아요
    }, MORE_SEARCH_DELAY);
  }

  function choose(i) {
    const stock = items[i];
    if (!stock) return;
    onSelect(stock);
    close();
  }

  // 글자를 입력할 때마다 검색
  input.addEventListener("input", () => {
    items = searchStocks(input.value, getMarket());
    activeIndex = -1;
    if (input.value.trim() === "") {
      close();
      return;
    }
    searchMore(input.value); // 기억해 둔 결과가 있으면 여기서 바로 덧붙여져요
    render();
  });

  // 키보드 조작: ↓ ↑ 로 이동, Enter로 선택, Esc로 닫기
  input.addEventListener("keydown", (e) => {
    if (listEl.hidden || items.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % items.length;
      render();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + items.length) % items.length;
      render();
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(activeIndex >= 0 ? activeIndex : 0); // 선택이 없으면 첫 번째 결과
    } else if (e.key === "Escape") {
      close();
    }
  });

  // 입력칸 밖을 누르면 닫기
  input.addEventListener("blur", close);

  return { close };
}
