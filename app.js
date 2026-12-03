const TIPS = [
  "Порада: Caps Lock додає +50% до швидкості хакінгу.",
  "Порада: справжні хакери працюють лише в капюшоні. Навіть влітку.",
  "Порада: якщо не зламується — просто друкуй швидше.",
  "Порада: два хакери на одній клавіатурі зламують удвічі швидше.",
  "Порада: завантажте ще трохи RAM. Безкоштовно. Без SMS.",
  "Порада: кажіть «I'm in» після кожного успішного GET.",
  "Порада: зелений текст на чорному тлі — це 90% безпеки.",
  ...OPSEC_TIPS,
];

const HACK_LINES = [
  "Ініціалізація кібер-капюшона...",
  "Обхід файрволу [██████████] 100%",
  "Підключення до мейнфрейму через 7 проксі...",
  "Розшифровка паролю: hunter2 ... ok",
];

const list = document.getElementById("challenges");
const count = document.getElementById("count");
const form = document.getElementById("filters");
const prevBtn = document.getElementById("prev");
const nextBtn = document.getElementById("next");

let currentPath = null;
let prevUrl = null;
let nextUrl = null;

document.getElementById("api-url").textContent = API_URL;

async function hackingIntro() {
  for (const text of HACK_LINES) {
    print(text);
    await sleep(250);
  }
}

// у практиці лише опубліковані задачі; свої чернетки автор бачить у бункері
function challengesPath() {
  const params = new URLSearchParams({
    status: "active"
  });
  for (const [key, value] of new FormData(form)) {
    if (value) params.set(key, value);
  }
  return `/challenges/?${params}`;
}

function renderPage(page) {
  list.replaceChildren(...page.results.map(challengeCard));
  if (page.results.length === 0) list.append(emptyItem("Нічого не знайдено. Навіть у даркнеті."));
  count.textContent = `[${page.count}]`;
  prevUrl = page.previous;
  nextUrl = page.next;
  prevBtn.disabled = !prevUrl;
  nextBtn.disabled = !nextUrl;
}

async function loadChallenges(path = challengesPath()) {
  currentPath = path;
  print(`GET ${path.replace(API_URL, "")}`);
  try {
    const page = await api(path);
    renderPage(page);
    print(`I'm in. Викрадено задач: ${page.results.length} з ${page.count}.`);
  } catch (error) {
    print(errorText(error), "err");
  }
}

async function loadCategories() {
  try {
    const categories = await loadCategoryOptions(form.elements.category, {
      withAny: true
    });
    print(`Категорій знайдено: ${categories.length}.`);
  } catch (error) {
    print(errorText(error), "err");
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadChallenges();
});
prevBtn.addEventListener("click", () => prevUrl && loadChallenges(prevUrl));
nextBtn.addEventListener("click", () => nextUrl && loadChallenges(nextUrl));

// після здачі флагу оновлюємо лічильник розв'язків і first blood на картках
document.addEventListener("challenge-solved", () => loadChallenges(currentPath));

/* ---------- tips ---------- */

let tipIndex = 0;

function nextTip() {
  document.getElementById("tip").textContent = TIPS[tipIndex];
  tipIndex = (tipIndex + 1) % TIPS.length;
}
nextTip();
setInterval(nextTip, 5000);

/* ---------- start ---------- */

initNav();
hackingIntro().then(() => {
  showFlash();
  return Promise.all([loadCategories(), loadChallenges()]);
});