const eventId = Number(new URLSearchParams(location.search).get("id"));

const challengeList = document.getElementById("challenges");
const scoreboardBody = document.getElementById("scoreboard");
const addForm = document.getElementById("add-form");
const editForm = document.getElementById("edit-form");

let ctf = null;
let me = null;
let eventChallenges = [];
let initialEdit = {};

const canManage = () => Boolean(me) && (me.is_staff || me.id === ctf.organizer.id);
const hasStarted = () => eventPhase(ctf).key !== "soon";

/* ---------- header ---------- */

function renderHeader() {
  const title = document.getElementById("title");
  title.textContent = ctf.title;
  title.dataset.text = ctf.title;
  document.title = `GenericCTF :: ${ctf.title}`;
  document.getElementById("dates").textContent = `${fmtDate(ctf.start)} → ${fmtDate(ctf.end)} · організатор: ${
    ctf.organizer.username
  }`;
  document.getElementById("description").textContent = ctf.description || "Опису немає. Таємниця — теж OPSEC.";
  document.getElementById("scoreboard-link").href = `scoreboard.html?event=${ctf.id}`;
  tick();
}

let lastPhase = null;

function tick() {
  const phase = eventPhase(ctf);
  const slot = document.getElementById("phase");
  slot.textContent = phaseText(ctf);
  slot.className = `phase-big ${phase.key}`;
  // фаза змінилась (старт чи кінець) — приватні задачі з'явились або зникли, перезавантажуємо
  if (lastPhase && lastPhase !== phase.key) {
    print(phase.key === "live" ? "GO GO GO! Змагання почалось." : "Час вийшов. Клавіатури на стіл.", "warn");
    refreshAll();
  }
  lastPhase = phase.key;
}

/* ---------- challenges ---------- */

async function loadChallenges() {
  print(`GET /events/${eventId}/challenges/`);
  try {
    eventChallenges = await api(`/events/${eventId}/challenges/`);
    challengeList.replaceChildren(...eventChallenges.map(challengeCard));
    if (eventChallenges.length === 0) challengeList.append(emptyItem("Задач поки немає. Організатор ще точить експлойти."));
    document.getElementById("challenge-count").textContent = `[${eventChallenges.length}]`;

    const phase = eventPhase(ctf).key;
    document.getElementById("challenge-hint").textContent =
      phase === "soon" ?
      "Приватні задачі з'являться на старті. Не намагайтесь угадати URL — ми бачимо ваші 404." :
      phase === "live" ?
      "Змагання йде: здавайте флаги, у залік ідуть лише розв'язки до кінця таймера." :
      "Змагання завершено. Скорборд заморожено, як ваш ноутбук під час апдейту Windows.";
    if (canManage()) renderManageList();
  } catch (error) {
    print(errorText(error), "err");
  }
}

/* ---------- scoreboard ---------- */

async function loadScoreboard() {
  try {
    const page = await api(`/scoreboard/?event=${eventId}`, {
      auth: false
    });
    scoreboardBody.replaceChildren(
      ...page.results.slice(0, 10).map((row) =>
        el(
          "tr", {
            class: row.place <= 3 ? `top top-${row.place}` : ""
          },
          el("td", {}, `#${row.place}`),
          el("td", {}, row.user.username),
          el("td", {}, row.score),
          el("td", {}, row.solved),
          el("td", {}, row.first_bloods)
        )
      )
    );
    if (page.results.length === 0) {
      scoreboardBody.append(el("tr", {}, el("td", {
        colSpan: 5,
        class: "empty"
      }, "Ще ніхто нічого не зламав.")));
    }
  } catch (error) {
    print(errorText(error), "err");
  }
}

/* ---------- organizer ---------- */

function renderManageList() {
  let rows = document.getElementById("manage-list");
  if (!rows) {
    rows = el("ul", {
      id: "manage-list",
      class: "rows"
    });
    addForm.after(rows);
  }
  rows.replaceChildren(
    ...eventChallenges.map((challenge) =>
      el(
        "li", {
          class: "row"
        },
        el(
          "span", {},
          `${challenge.title} · ${challenge.points} XP`,
          challenge.is_private ? el("span", {
            class: "badge private"
          }, "PRIVATE") : null
        ),
        hasStarted() ?
        null :
        el(
          "div", {
            class: "row-actions"
          },
          actionButton("Прибрати", () => removeChallenge(challenge), "danger")
        )
      )
    )
  );
}

async function loadCandidates() {
  try {
    const page = await api("/challenges/?status=active&page_size=100&ordering=title");
    const taken = new Set(eventChallenges.map((challenge) => challenge.id));
    const options = page.results
      // чужу приватну задачу бекенд однаково не дасть додати (400), тож не пропонуємо її
      .filter((challenge) => !taken.has(challenge.id))
      .filter((challenge) => !challenge.is_private || me.is_staff || challenge.author.id === me.id)
      .map(
        (challenge) =>
        new Option(
          `${challenge.title} · ${challenge.points} XP${challenge.is_private ? " · PRIVATE" : ""} · ${challenge.author.username}`,
          challenge.id
        )
      );
    addForm.elements.challenge.replaceChildren(...options);
    addForm.querySelector("button").disabled = hasStarted() || options.length === 0;
  } catch (error) {
    print(errorText(error), "err");
  }
}

async function removeChallenge(challenge) {
  print(`DELETE /events/${eventId}/challenges/${challenge.id}/`);
  try {
    await api(`/events/${eventId}/challenges/${challenge.id}/`, {
      method: "DELETE"
    });
    print(`«${challenge.title}» прибрано зі змагання. Сама задача лишилась у практиці.`);
    await refreshAll();
  } catch (error) {
    print(errorText(error), "err");
  }
}

addForm.addEventListener("submit", async (submitEvent) => {
  submitEvent.preventDefault();
  showFieldErrors(addForm);
  const challenge = Number(addForm.elements.challenge.value);
  print(`POST /events/${eventId}/challenges/ {"challenge": ${challenge}}`);
  try {
    const added = await api(`/events/${eventId}/challenges/`, {
      method: "POST",
      body: {
        challenge
      }
    });
    print(`«${added.title}» додано до змагання.`);
    await refreshAll();
  } catch (error) {
    showFieldErrors(addForm, error.data?.fields);
    print(errorText(error), "err");
  }
});

function fillEditForm() {
  initialEdit = {
    title: ctf.title,
    description: ctf.description,
    discord_webhook: ctf.discord_webhook ?? "",
    start: toLocalInput(ctf.start),
    end: toLocalInput(ctf.end),
  };
  for (const [name, value] of Object.entries(initialEdit)) editForm.elements[name].value = value;
}

// відправляємо лише змінені поля: datetime-local губить секунди, і незмінений старт виглядав би як зміна
editForm.addEventListener("submit", async (submitEvent) => {
  submitEvent.preventDefault();
  showFieldErrors(editForm);
  const values = formValues(editForm);
  const changed = {};
  for (const [name, value] of Object.entries(values)) {
    if (value === initialEdit[name]) continue;
    changed[name] = name === "start" || name === "end" ? fromLocalInput(value) : value;
  }
  if (Object.keys(changed).length === 0) {
    print("Нічого не змінено. Ctrl+S без змін — класика.", "warn");
    return;
  }
  print(`PATCH /events/${eventId}/ ${Object.keys(changed).join(", ")}`);
  try {
    ctf = await api(`/events/${eventId}/`, {
      method: "PATCH",
      body: changed
    });
    print("Збережено.");
    renderHeader();
    fillEditForm();
    await refreshAll();
  } catch (error) {
    showFieldErrors(editForm, error.data?.fields);
    print(errorText(error), "err");
  }
});

document.getElementById("delete-event").addEventListener("click", async () => {
  if (!confirm(`Стерти змагання «${ctf.title}»? Задачі лишаться в практиці, а от скорборд — ні.`)) return;
  print(`DELETE /events/${eventId}/`);
  try {
    await api(`/events/${eventId}/`, {
      method: "DELETE"
    });
    flash(`Змагання «${ctf.title}» стерто. Ніхто не дізнається. Окрім логів.`);
    location.href = "events.html";
  } catch (error) {
    print(errorText(error), "err");
  }
});

// дострокове завершення: кінець через 10 секунд, а не «зараз» —
// бекенд відхиляє end у минулому, а поки запит дійде, «зараз» уже минуло б
const FINISH_DELAY_MS = 10_000;

document.getElementById("finish-event").addEventListener("click", async () => {
  if (!confirm(`Завершити «${ctf.title}» за 10 секунд? Після цього змагання вже не змінити.`)) return;
  const end = new Date(Date.now() + FINISH_DELAY_MS).toISOString();
  print(`PATCH /events/${eventId}/ end`);
  try {
    ctf = await api(`/events/${eventId}/`, {
      method: "PATCH",
      body: {
        end
      }
    });
    print("Таймер самознищення запущено: 10 секунд. Хто не встиг — той не встиг.", "warn");
    renderHeader();
    fillEditForm();
    refreshManageButtons();
  } catch (error) {
    print(errorText(error), "err");
  }
});

function refreshManageButtons() {
  const phase = eventPhase(ctf).key;
  // після старту бекенд не дає видалити змагання (409): його розв'язки вже в скорборді
  document.getElementById("delete-event").disabled = phase !== "soon";
  // достроково завершити можна лише змагання, що йде, і лише якщо до кінця більше 10 секунд
  document.getElementById("finish-event").disabled =
    phase !== "live" || Date.parse(ctf.end) - Date.now() <= FINISH_DELAY_MS;
}

/* ---------- start ---------- */

async function refreshAll() {
  refreshManageButtons();
  await loadChallenges();
  await Promise.all([loadScoreboard(), canManage() ? loadCandidates() : null]);
}

document.addEventListener("challenge-solved", loadScoreboard);

async function start() {
  showFlash();
  me = await initNav();
  if (!eventId) {
    print("Не вказано id змагання. Спробуйте events.html.", "err");
    return;
  }
  print(`GET /events/${eventId}/`);
  try {
    ctf = await api(`/events/${eventId}/`);
  } catch (error) {
    print(errorText(error), "err");
    return;
  }
  renderHeader();
  if (canManage()) {
    document.getElementById("manage").hidden = false;
    fillEditForm();
  }
  await refreshAll();
  setInterval(tick, 1000);
}

start();