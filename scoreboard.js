const scope = document.getElementById("scope");
const rows = document.getElementById("rows");
const count = document.getElementById("count");
const prevBtn = document.getElementById("prev");
const nextBtn = document.getElementById("next");

let prevUrl = null;
let nextUrl = null;

function scoreboardPath() {
  const event = scope.elements.event.value;
  return event ? `/scoreboard/?event=${event}` : "/scoreboard/";
}

function renderRows(page) {
  rows.replaceChildren(
    ...page.results.map((row) =>
      el(
        "tr", {
          class: row.place <= 3 ? `top top-${row.place}` : ""
        },
        el("td", {}, `#${row.place}`),
        el("td", {}, row.user.username),
        el("td", {}, row.score),
        el("td", {}, row.solved),
        el("td", {}, row.first_bloods),
        el("td", {}, fmtDate(row.last_solve_at))
      )
    )
  );
  if (page.results.length === 0) {
    rows.append(el("tr", {}, el("td", {
      colSpan: 6,
      class: "empty"
    }, "Ще ніхто нічого не зламав. Будьте першим.")));
  }
  count.textContent = `[${page.count}]`;
  prevUrl = page.previous;
  nextUrl = page.next;
  prevBtn.disabled = !prevUrl;
  nextBtn.disabled = !nextUrl;
}

async function loadScoreboard(path = scoreboardPath()) {
  print(`GET ${path.replace(API_URL, "")}`);
  try {
    const page = await api(path, {
      auth: false
    });
    renderRows(page);
    const leader = page.results[0];
    print(leader ? `Лідер: ${leader.user.username} (${leader.score} XP). Решта — тренуйтесь.` : "Скорборд порожній.");
  } catch (error) {
    print(errorText(error), "err");
  }
}

async function loadEvents() {
  try {
    const events = await api("/events/", {
      auth: false
    });
    scope.elements.event.append(
      ...events.map((event) => new Option(`${event.title} [${eventPhase(event).label}]`, event.id))
    );
  } catch (error) {
    print(errorText(error), "err");
  }
}

scope.elements.event.addEventListener("change", () => {
  const event = scope.elements.event.value;
  history.replaceState(null, "", event ? `?event=${event}` : location.pathname);
  loadScoreboard();
});
prevBtn.addEventListener("click", () => prevUrl && loadScoreboard(prevUrl));
nextBtn.addEventListener("click", () => nextUrl && loadScoreboard(nextUrl));

async function start() {
  showFlash();
  initNav();
  await loadEvents();
  const fromUrl = new URLSearchParams(location.search).get("event");
  if (fromUrl) scope.elements.event.value = fromUrl;
  await loadScoreboard();
}

start();