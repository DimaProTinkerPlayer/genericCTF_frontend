const list = document.getElementById("events");
const count = document.getElementById("count");
const eventForm = document.getElementById("event-form");

let events = [];

function eventCard(event) {
  const phase = eventPhase(event);
  const open = () => (location.href = `event.html?id=${event.id}`);
  return el(
    "li", {
      class: `card event-card ${phase.key}`,
      tabIndex: 0,
      onclick: open,
      onkeydown: (keyEvent) => keyEvent.key === "Enter" && open(),
    },
    el("h3", {}, event.title),
    el(
      "p", {
        class: "meta"
      },
      el("span", {
        class: `phase ${phase.key}`,
        "data-event-id": event.id
      }, phaseText(event)),
      el("br"),
      `${fmtDate(event.start)} → ${fmtDate(event.end)}`,
      el("br"),
      `організатор: ${event.organizer.username}`
    )
  );
}

function render() {
  list.replaceChildren(...events.map(eventCard));
  if (events.length === 0) list.append(emptyItem("Змагань немає. Затишшя перед DDoS."));
  count.textContent = `[${events.length}]`;
}

// таймери оновлюємо щосекунди без повторного запиту до API
function tick() {
  for (const slot of list.querySelectorAll("[data-event-id]")) {
    const event = events.find((item) => item.id === Number(slot.dataset.eventId));
    if (!event) continue;
    const phase = eventPhase(event);
    slot.textContent = phaseText(event);
    slot.className = `phase ${phase.key}`;
  }
}

async function loadEvents() {
  print("GET /events/");
  try {
    events = await api("/events/");
    render();
    const live = events.filter((event) => eventPhase(event).key === "live").length;
    print(`Змагань: ${events.length}, зараз у LIVE: ${live}.`);
  } catch (error) {
    print(errorText(error), "err");
  }
}

eventForm.addEventListener("submit", async (submitEvent) => {
  submitEvent.preventDefault();
  showFieldErrors(eventForm);
  const values = formValues(eventForm);
  print("POST /events/ (webhook у лог не пишемо: там токен)");
  try {
    const created = await api("/events/", {
      method: "POST",
      body: {
        ...values,
        start: fromLocalInput(values.start),
        end: fromLocalInput(values.end)
      },
    });
    flash(`Змагання «${created.title}» створено. Тепер додайте задачі до старту.`);
    location.href = `event.html?id=${created.id}`;
  } catch (error) {
    showFieldErrors(eventForm, error.data?.fields);
    print(errorText(error), "err");
  }
});

async function start() {
  showFlash();
  const me = await initNav();
  // створювати змагання може лише організатор або адмін (бекенд інакше дасть 403)
  const canOrganize = Boolean(me) && (me.role === "organizer" || me.is_staff);
  document.getElementById("create").hidden = !canOrganize;
  const hint = document.getElementById("login-hint");
  hint.hidden = canOrganize;
  if (me && !canOrganize) {
    hint.textContent = "Хочете провести свій CTF? Роль організатора видає Рада анонімусів (адмін). Хабарі не приймаємо.";
  }
  await loadEvents();
  setInterval(tick, 1000);
}

start();