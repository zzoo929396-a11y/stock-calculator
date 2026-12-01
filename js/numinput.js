// =========================================================
// numinput.js — 숫자 입력칸에 쉼표(1,080,000) 붙이기
//
// 브라우저의 숫자 전용 칸(type="number")은 쉼표를 표시할 수 없어요.
// 그래서 일반 글자 칸(type="text")을 쓰고, 입력할 때마다 직접 쉼표를 넣어요.
//
// 위쪽 함수들은 "글자를 받아서 글자를 돌려주기"만 해서 테스트하기 쉬워요.
// 맨 아래 setupCommaInput만 실제 입력칸(화면)을 다뤄요.
// =========================================================

/**
 * 숫자와 소수점만 남겨요. 소수점은 첫 번째 것만 남겨요.
 * 예) "$1,234.5.6abc" → "1234.56"
 */
function sanitizeNumberText(text) {
  let s = String(text).replace(/[^0-9.]/g, "");
  const dot = s.indexOf(".");
  if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, "");
  return s;
}

/**
 * 입력 중인 글자에 쉼표를 넣어요.
 * 입력 중인 상태를 그대로 살려요: "12." 은 "12." 그대로, "1.50" 은 "1.50" 그대로
 * 예) "1080000" → "1,080,000",  "1234.5" → "1,234.5",  "007" → "7",  ".5" → "0.5"
 */
function formatNumberText(text) {
  const s = sanitizeNumberText(text);
  if (s === "") return "";

  const [rawInt, decPart] = s.split("."); // 소수점이 없으면 decPart는 undefined
  let intPart = rawInt.replace(/^0+(?=\d)/, ""); // 앞에 붙은 0 지우기 (0 하나는 남김)
  if (intPart === "") intPart = "0";             // ".5" → "0.5"

  // 오른쪽부터 세 자리마다 쉼표: 정규식이 "뒤에 숫자가 3의 배수만큼 남은 자리"를 찾아요
  intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart === undefined ? intPart : intPart + "." + decPart;
}

/** 쉼표가 들어간 글자 → 숫자. 예) "1,080,000" → 1080000, 잘못된 값이면 NaN */
function parseNumberText(text) {
  return parseFloat(String(text).replace(/,/g, ""));
}

/**
 * 쉼표를 넣은 뒤 커서를 어디에 둘지 계산해요.
 * 쉼표가 늘거나 줄어도, 커서 앞에 있던 "숫자 개수"가 같도록 자리를 찾아요.
 * 예) "1000|"(커서 4번째 숫자 뒤) → "1,000|" (커서는 5번 자리)
 */
function caretAfterFormat(formatted, digitsBeforeCaret) {
  if (digitsBeforeCaret <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (formatted[i] !== ",") seen++;
    if (seen === digitsBeforeCaret) return i + 1;
  }
  return formatted.length;
}

/**
 * 숫자 → 입력칸에 넣을 글자 (쉼표 포함). 0 이하나 잘못된 값이면 빈칸.
 * maxDecimals: 소수점 최대 자리 (원화 0, 달러 4, 환율 2 등)
 * 예) (1080000, 0) → "1,080,000",  (123.45, 4) → "123.45"
 */
function formatNumberForInput(n, maxDecimals) {
  if (!(n > 0)) return "";
  return n.toLocaleString("en-US", { maximumFractionDigits: maxDecimals });
}

// ---------------------------------------------------------
// 실제 입력칸 연결
// ---------------------------------------------------------

/** 코드에서 입력칸에 숫자를 넣을 때 사용 (쉼표 붙여서) */
function setNumberInput(input, n, maxDecimals) {
  input.value = formatNumberForInput(n, maxDecimals);
  input.dataset.prev = input.value; // 직전 값 기억 (쉼표 지우기 판단에 써요)
}

/**
 * 입력칸에 "입력할 때마다 쉼표 넣기"를 연결해요.
 * ⚠️ 이 칸의 다른 input 이벤트보다 먼저 연결해야 해요. 그래야 다른 코드가 정리된 값을 읽어요.
 */
function setupCommaInput(input) {
  input.dataset.prev = input.value;

  input.addEventListener("input", (e) => {
    let raw = input.value;
    let caret = input.selectionStart ?? raw.length;
    const prev = input.dataset.prev || "";

    // 쉼표만 지워진 경우(숫자는 그대로): 쉼표 옆 숫자를 대신 지워요
    // 예) "1,|000"에서 Backspace → 쉼표 대신 1이 지워져서 "000" → "0"
    if (raw !== prev && raw.replace(/,/g, "") === prev.replace(/,/g, "")) {
      if (e.inputType === "deleteContentBackward" && caret > 0) {
        raw = raw.slice(0, caret - 1) + raw.slice(caret);
        caret--;
      } else if (e.inputType === "deleteContentForward") {
        raw = raw.slice(0, caret) + raw.slice(caret + 1);
      }
    }

    const digitsBeforeCaret = (raw.slice(0, caret).match(/[0-9.]/g) || []).length;
    const formatted = formatNumberText(raw);
    input.value = formatted;
    input.dataset.prev = formatted;

    if (document.activeElement === input) {
      const pos = caretAfterFormat(formatted, digitsBeforeCaret);
      input.setSelectionRange(pos, pos);
    }
  });
}
