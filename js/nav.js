// =========================================================
// nav.js — 페이지 이동 (7-5)
//
// 화면은 페이지 5개(<section class="page" data-page="…">)로 나뉘어 있어요.
// 한 번에 하나만 보여주고 나머지는 숨겨요. (새 HTML 파일로 이동하는 게 아니라 보이기/숨기기만 해요)
// 그래서 입력한 값은 페이지를 옮겨 다녀도 그대로 남아 있어요.
//
// data-go="페이지 이름"이 붙은 버튼을 누르면 그 페이지로 가요.
//   메뉴, 홈의 안내 버튼, 상단 요약 줄, "홈에서 자세히" 버튼이 모두 같은 방식이에요.
//
// 마지막에 보던 페이지를 기억해요 (7단계 마무리).
//   페이지를 옮길 때마다 이름을 저장하고, 앱을 다시 열면 그 페이지로 열어요.
// =========================================================

const PAGES = ["home", "holdings", "buy", "scenario", "settings"];
const LAST_PAGE_KEY = "watertaki.lastPage"; // 마지막에 보던 페이지 이름을 저장하는 키
let currentPage = "home";

/** 처음 열 페이지 고르기. 저장된 이름이 올바른 페이지면 그 페이지, 아니면 홈 */
function pickStartPage(saved) {
  return PAGES.includes(saved) ? saved : "home";
}

/** 저장된 마지막 페이지로 열기 (앱을 열 때 한 번 불러요) */
function openStartPage() {
  let saved = null;
  try {
    saved = localStorage.getItem(LAST_PAGE_KEY);
  } catch (e) {
    // 저장공간을 쓸 수 없는 브라우저(일부 비공개 모드)면 그냥 홈으로 열어요
  }
  showPage(pickStartPage(saved));
}

/** 페이지 보여주기. name: "home", "holdings", "buy", "scenario", "settings" */
function showPage(name) {
  if (!PAGES.includes(name)) return;
  currentPage = name;
  try {
    localStorage.setItem(LAST_PAGE_KEY, name);
  } catch (e) {
    // 저장하지 못해도 페이지 이동은 그대로 해요
  }

  document.querySelectorAll(".page").forEach((page) => {
    page.hidden = page.dataset.page !== name;
  });

  // 메뉴에서 지금 페이지 표시 (aria-current: 화면 읽기 프로그램에도 "현재 페이지"라고 알려줘요)
  document.querySelectorAll(".nav-item").forEach((item) => {
    const on = item.dataset.go === name;
    item.classList.toggle("active", on);
    if (on) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });

  window.scrollTo(0, 0); // 새 페이지는 맨 위부터
}

// data-go 버튼 연결
document.querySelectorAll("[data-go]").forEach((btn) => {
  btn.addEventListener("click", () => showPage(btn.dataset.go));
});

openStartPage();
