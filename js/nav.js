// =========================================================
// nav.js — 페이지 이동 (7-5)
//
// 화면은 페이지 5개(<section class="page" data-page="…">)로 나뉘어 있어요.
// 한 번에 하나만 보여주고 나머지는 숨겨요. (새 HTML 파일로 이동하는 게 아니라 보이기/숨기기만 해요)
// 그래서 입력한 값은 페이지를 옮겨 다녀도 그대로 남아 있어요.
//
// data-go="페이지 이름"이 붙은 버튼을 누르면 그 페이지로 가요.
//   메뉴, 홈의 안내 버튼, 상단 요약 줄, "홈에서 자세히" 버튼이 모두 같은 방식이에요.
// =========================================================

const PAGES = ["home", "holdings", "buy", "scenario", "settings"];
let currentPage = "home";

/** 페이지 보여주기. name: "home", "holdings", "buy", "scenario", "settings" */
function showPage(name) {
  if (!PAGES.includes(name)) return;
  currentPage = name;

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

showPage("home");
