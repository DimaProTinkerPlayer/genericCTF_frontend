const ACCESS_KEY = "access_token";
const REFRESH_KEY = "refresh_token";
const FLASH_KEY = "flash";

const DIFFICULTY = {
  easy: "script kiddie",
  medium: "h4x0r",
  hard: "1337 elite",
};

const STATUS = {
  draft: "чернетка (тссс)",
  review: "на перевірці в Ради",
  active: "у дикій природі",
  rejected: "забанено Радою",
};

const OPSEC_TIPS = [
  "OPSEC: стікер на вебкамері — це 50% кібербезпеки. Інші 50% — стікер на мікрофоні.",
  "OPSEC: пароль на стікері під клавіатурою — це не двофакторка.",
  "OPSEC: не фотографуйте монітор із флагом для сторіз. Навіть «на секундочку».",
  "OPSEC: VPN не робить вас невидимим, якщо ви одразу логінитесь в Instagram.",
  "OPSEC: не називайте Wi-Fi «FBI Surveillance Van 3». Сусіди вже нервують.",
  "OPSEC: rm -rf не видаляє ваші пости з форуму 2012 року.",
  "OPSEC: справжні хакери не хваляться флагами в Discord до кінця CTF.",
  "OPSEC: JWT — не пароль, але показувати його друзям теж не варто.",
  "OPSEC: hunter2 видно лише вам. Нам — ********.",
  "OPSEC: капюшон не захищає від логів сервера. Перевірено.",
];

const randomOpsecTip = () => OPSEC_TIPS[Math.floor(Math.random() * OPSEC_TIPS.length)];

/* ---------- DOM ---------- */

// el("a", {href: "x", class: "y", onclick: fn}, "текст", child) — щоб не писати createElement по 5 рядків
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function emptyItem(text) {
  return el("li", {
    class: "empty"
  }, text);
}

/* ---------- console ---------- */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function print(text, kind = "") {
  const log = document.getElementById("log");
  if (!log) return;
  log.append(el("span", {
    class: kind
  }, `> ${text}\n`));
  log.scrollTop = log.scrollHeight;
}

// повідомлення, яке треба показати вже на наступній сторінці (після редіректу)
function flash(text) {
  sessionStorage.setItem(FLASH_KEY, text);
}

function showFlash() {
  const text = sessionStorage.getItem(FLASH_KEY);
  if (text) {
    sessionStorage.removeItem(FLASH_KEY);
    print(text, "warn");
  }
}

/* ---------- dates ---------- */

function fmtDate(iso) {
  return iso ? new Date(iso).toLocaleString("uk-UA") : "—";
}

// ISO з бекенду -> значення для <input type="datetime-local"> у локальному часі
function toLocalInput(iso) {
  const date = new Date(iso);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

// значення з <input type="datetime-local"> -> ISO з часовим поясом для бекенду
function fromLocalInput(value) {
  return value ? new Date(value).toISOString() : undefined;
}

function countdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const time = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return days ? `${days}д ${time}` : time;
}

function eventPhase(event, now = Date.now()) {
  const start = Date.parse(event.start);
  const end = Date.parse(event.end);
  if (now < start) return {
    key: "soon",
    label: "СКОРО",
    left: start - now,
    until: "до старту"
  };
  if (now < end) return {
    key: "live",
    label: "LIVE",
    left: end - now,
    until: "до кінця"
  };
  return {
    key: "over",
    label: "ЗАВЕРШЕНО",
    left: 0,
    until: ""
  };
}

function phaseText(event) {
  const phase = eventPhase(event);
  return phase.key === "over" ? phase.label : `${phase.label} · ${phase.until} ${countdown(phase.left)}`;
}

/* ---------- tokens ---------- */

const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY);
  },
  save({
    access,
    refresh
  }) {
    if (access) localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

// залогінений = є refresh-токен; access може вже протухнути, його оновить api()
const isLoggedIn = () => Boolean(tokens.refresh);

/* ---------- API ---------- */

class ApiError extends Error {
  constructor(status, data) {
    super(data?.error ?? `HTTP ${status}`);
    this.status = status;
    this.data = data;
  }
}

function errorText(error) {
  const fields = error.data?.fields ?
    Object.entries(error.data.fields)
    .map(([key, value]) => ` ${key}: ${[].concat(value).join(" ")}`)
    .join(";") :
    "";
  return error.status ? `HTTP ${error.status}: ${error.message}${fields}` : error.message;
}

let refreshing = null;

// один спільний refresh, навіть якщо кілька запитів отримали 401 одночасно
function refreshAccess() {
  refreshing ??= (async () => {
    print("Access-токен протух. Регенерую через refresh-токен...", "warn");
    const response = await fetch(`${API_URL}/auth/token/refresh/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        refresh: tokens.refresh
      }),
    });
    if (!response.ok) throw new ApiError(response.status, null);
    tokens.save(await response.json());
    print("I'm in. Знову. Логінитись не довелось.", "warn");
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

let authRequired = false;

function sessionLost() {
  tokens.clear();
  if (authRequired) {
    flash("Refresh-токен теж протух. Сесію знищено, увійдіть знову.");
    location.replace(loginUrl());
  } else {
    print("Сесія протухла. Ви знову анонім (у поганому сенсі).", "err");
    renderNav(null);
  }
}

async function api(path, {
  method = "GET",
  body,
  auth = true
} = {}) {
  const url = path.startsWith("http") ? path : API_URL + path;

  const send = async () => {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`;
    try {
      return await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, {
        error: `ACCESS DENIED: мейнфрейм не відповідає. Запустіть бекенд на ${API_URL} і перевірте CORS.`,
      });
    }
  };

  let response = await send();
  if (response.status === 401 && auth && tokens.refresh) {
    try {
      await refreshAccess();
    } catch {
      sessionLost();
    }
    response = await send();
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}

/* ---------- auth flow ---------- */

function currentPage() {
  return (location.pathname.split("/").pop() || "index.html") + location.search;
}

function loginUrl(next = currentPage()) {
  return `login.html?next=${encodeURIComponent(next)}`;
}

// лише сторінки цього ж сайту, щоб ?next= не можна було використати для редіректу на чужий сайт
function safeNext(value) {
  return /^[a-z-]+\.html(\?[\w=&%.-]*)?$/.test(value ?? "") ? value : "lair.html";
}

function requireAuth() {
  if (!isLoggedIn()) {
    flash("Бункер лише для своїх. Спершу увійдіть.");
    location.replace(loginUrl());
    return false;
  }
  authRequired = true;
  return true;
}

function redirectIfLoggedIn() {
  if (!isLoggedIn()) return false;
  location.replace(safeNext(new URLSearchParams(location.search).get("next")));
  return true;
}

let mePromise = null;

function loadMe() {
  mePromise ??= isLoggedIn() ? api("/auth/me/").catch(() => null) : Promise.resolve(null);
  return mePromise;
}

// refresh-токен іде в чорний список на сервері, тож навіть викрадений він більше не спрацює
async function logout() {
  const refresh = tokens.refresh;
  if (refresh) {
    await api("/auth/logout/", {
      method: "POST",
      body: {
        refresh
      },
      auth: false
    }).catch(() => null);
  }
  tokens.clear();
  flash("rm -rf ~/.tokens && refresh у чорному списку. Сліди стерто, ви вийшли.");
  location.href = "index.html";
}

/* ---------- nav ---------- */

function navLink(href, text) {
  const link = el("a", {
    href
  }, text);
  if (currentPage().split("?")[0] === href) link.setAttribute("aria-current", "page");
  return link;
}

function renderNav(me) {
  const nav = document.getElementById("nav");
  if (!nav) return;

  const pages = el(
    "div", {
      class: "nav-pages"
    },
    navLink("index.html", "[ задачі ]"),
    navLink("events.html", "[ змагання ]"),
    navLink("scoreboard.html", "[ скорборд ]"),
    navLink("lair.html", "[ бункер ]")
  );

  const account = el("div", {
    class: "nav-account"
  });
  if (me) {
    account.append(
      el("span", {
        class: "user-tag"
      }, `root@${me.username}${me.is_staff ? " #admin" : ""}`),
      el("button", {
        type: "button",
        onclick: logout
      }, "Вийти (стерти сліди)")
    );
  } else {
    account.append(navLink("login.html", "Увійти"), navLink("register.html", "Приєднатися"));
  }

  nav.replaceChildren(pages, account);
}

async function initNav() {
  renderNav(isLoggedIn() ? {
    username: "...",
    is_staff: false
  } : null);
  const me = await loadMe();
  renderNav(isLoggedIn() ? (me ?? {
    username: "???",
    is_staff: false
  }) : null);
  return me;
}

/* ---------- forms ---------- */

function formValues(form) {
  return Object.fromEntries(new FormData(form));
}

// помилки з {"fields": {...}} показуються під відповідним полем форми
function showFieldErrors(form, fields = {}) {
  for (const slot of form.querySelectorAll("[data-error-for]")) {
    slot.textContent = [].concat(fields?.[slot.dataset.errorFor] ?? []).join(" ");
  }
}

function actionButton(label, onClick, kind = "") {
  const button = el("button", {
    type: "button",
    class: kind
  }, label);
  button.addEventListener("click", async () => {
    button.disabled = true;
    await onClick();
    button.disabled = false;
  });
  return button;
}

async function loadCategoryOptions(select, {
  withAny = false
} = {}) {
  const categories = await api("/categories/", {
    auth: false
  });
  const options = categories.map((category) => new Option(category.name, category.id));
  select.replaceChildren(...(withAny ? [new Option("*", "")] : []), ...options);
  return categories;
}

/* ---------- challenge dialog: деталі задачі й здача флагу ---------- */

let dialog = null;

function challengeDialog() {
  if (dialog) return dialog;

  const body = el("pre", {
    class: "detail-body"
  });
  const flagInput = el("input", {
    name: "flag",
    placeholder: "CTF{...}",
    autocomplete: "off",
    spellcheck: false,
    required: true,
  });
  const flagForm = el(
    "form", {
      class: "flag-form"
    },
    el("label", {}, "> flag", flagInput),
    el("button", {
      type: "submit"
    }, "ЗДАТИ ФЛАГ")
  );
  const verdict = el("p", {
    class: "verdict",
    role: "status"
  });
  const attempts = el("ul", {
    class: "attempts"
  });
  const hint = el("p", {
    class: "hint"
  });

  dialog = el(
    "dialog", {
      class: "detail"
    },
    body,
    flagForm,
    verdict,
    hint,
    attempts,
    el("form", {
      method: "dialog"
    }, el("button", {}, "[ESC] вийти з мейнфрейму"))
  );
  Object.assign(dialog, {
    body,
    flagForm,
    flagInput,
    verdict,
    attempts,
    hint
  });
  document.body.append(dialog);

  flagForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await submitFlag(dialog.challengeId, flagInput.value);
  });
  return dialog;
}

function renderAttempts(list) {
  const box = challengeDialog().attempts;
  box.replaceChildren(
    ...list.map((attempt) =>
      el(
        "li", {
          class: attempt.is_correct ? "ok-line" : "bad-line"
        },
        `${fmtDate(attempt.created_at)} · ${attempt.is_correct ? "ACCESS GRANTED" : "ACCESS DENIED"}`
      )
    )
  );
}

async function loadAttempts(id) {
  try {
    renderAttempts(await api(`/challenges/${id}/submissions/`));
  } catch {
    renderAttempts([]);
  }
}

async function submitFlag(id, flag) {
  const {
    verdict,
    flagForm,
    flagInput
  } = challengeDialog();
  const button = flagForm.querySelector("button");
  button.disabled = true;
  print(`POST /challenges/${id}/submissions/ {"flag": "********"}`);
  try {
    const result = await api(`/challenges/${id}/submissions/`, {
      method: "POST",
      body: {
        flag
      }
    });
    if (result.correct) {
      verdict.className = "verdict good";
      verdict.textContent = "ACCESS GRANTED. Флаг прийнято. Не постіть його в Twitter.";
      print("Флаг прийнято. I'm in.", "");
      flagInput.value = "";
      renderDetail(await api(`/challenges/${id}/`));
      document.dispatchEvent(new CustomEvent("challenge-solved", {
        detail: {
          id
        }
      }));
    } else {
      verdict.className = "verdict bad";
      verdict.textContent = "ACCESS DENIED. Неправильний флаг. Спробуйте hunter2 (жарт, не пробуйте).";
      print("Флаг не підійшов.", "err");
    }
    await loadAttempts(id);
  } catch (error) {
    verdict.className = "verdict bad";
    const messages = {
      409: "Вже розв'язано. Двічі один флаг не здають — це вже не хакінг, а бюрократія.",
      429: "Забагато спроб. Брутфорс — не OPSEC. Видихніть і спробуйте за хвилину.",
    };
    verdict.textContent = messages[error.status] ?? errorText(error);
    print(errorText(error), "err");
  } finally {
    button.disabled = false;
  }
}

function renderDetail(c) {
  challengeDialog().body.textContent = [
    `== ${c.title} ==${c.is_private ? "  [PRIVATE: лише для CTF]" : ""}`,
    "",
    c.description,
    "",
    `складність : ${DIFFICULTY[c.difficulty] ?? c.difficulty}`,
    `бали       : ${c.points} XP`,
    `категорія  : ${c.category_name}`,
    `автор      : ${c.author?.username ?? "anonymous"}`,
    `статус     : ${STATUS[c.status] ?? c.status}`,
    `підключення: ${c.connection_info || "—"}`,
    `розв'язків : ${c.solves}`,
    `first blood: ${
      c.first_blood ? `${c.first_blood.user.username} (+${c.first_blood.bonus} XP)` : "ще ніхто. Будь першим."
    }`,
    `створено   : ${fmtDate(c.created_at)}`,
  ].join("\n");
}

async function openChallenge(id) {
  const box = challengeDialog();
  print(`GET /challenges/${id}/`);
  try {
    const c = await api(`/challenges/${id}/`);
    box.challengeId = id;
    renderDetail(c);

    const me = await loadMe();
    const canSubmit = Boolean(me) && c.status === "active";
    box.flagForm.hidden = !canSubmit;
    box.verdict.textContent = "";
    box.verdict.className = "verdict";
    box.hint.textContent = me ?
      c.status === "active" ?
      "" :
      "Флаги приймаються лише для опублікованих задач." :
      "Щоб здати флаг, увійдіть. Анонімність — це добре, але бали анонімам не нараховуються.";
    renderAttempts([]);
    if (me) await loadAttempts(id);
    box.showModal();
    if (canSubmit) box.flagInput.focus();
  } catch (error) {
    print(errorText(error), "err");
  }
}

/* ---------- challenge card ---------- */

function challengeCard(challenge) {
  const open = () => openChallenge(challenge.id);
  const category = challenge.category_name ?? challenge.category;
  return el(
    "li", {
      class: "card",
      tabIndex: 0,
      onclick: open,
      onkeydown: (event) => event.key === "Enter" && open(),
    },
    el("h3", {}, challenge.title),
    el(
      "p", {
        class: "meta"
      },
      el("span", {
        class: `badge ${challenge.difficulty}`
      }, DIFFICULTY[challenge.difficulty] ?? challenge.difficulty),
      challenge.is_private ? el("span", {
        class: "badge private"
      }, "PRIVATE") : null,
      `${challenge.points} XP`,
      el("br"),
      `категорія: ${category}`,
      challenge.author ? el("br") : null,
      challenge.author ?
      `автор: ${challenge.author.username} · розв'язків: ${challenge.solves}` :
      null,
      challenge.first_blood ? el("br") : null,
      challenge.first_blood ? el("span", {
        class: "blood"
      }, `first blood: ${challenge.first_blood.user.username}`) : null
    )
  );
}

/* ---------- matrix rain ---------- */

function matrixRain() {
  const canvas = document.getElementById("matrix");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const chars = "アイウエオカキクケコサシスセソ0123456789ABCDEF$#@%&";
  const size = 16;
  let drops = [];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    drops = Array.from({
        length: Math.ceil(canvas.width / size)
      }, () =>
      Math.floor((Math.random() * canvas.height) / size)
    );
  }

  function draw() {
    ctx.fillStyle = "rgba(2, 6, 2, 0.08)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#33ff66";
    ctx.font = `${size}px monospace`;
    drops.forEach((y, x) => {
      ctx.fillText(chars[Math.floor(Math.random() * chars.length)], x * size, y * size);
      drops[x] = y * size > canvas.height && Math.random() > 0.975 ? 0 : y + 1;
    });
  }

  resize();
  window.addEventListener("resize", resize);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setInterval(draw, 50);
  }
}

function footerTip() {
  const slot = document.getElementById("opsec");
  if (slot) slot.textContent = randomOpsecTip();
}

document.addEventListener("DOMContentLoaded", () => {
  matrixRain();
  footerTip();
});