const challengeForm = document.getElementById("challenge-form");
const categoryForm = document.getElementById("category-form");
const myList = document.getElementById("my-challenges");
const reviewList = document.getElementById("review-challenges");
const categoryList = document.getElementById("categories");

let me = null;

/* ---------- render ---------- */

function row(challenge, buttons) {
  return el(
    "li", {
      class: "row"
    },
    el(
      "div", {},
      el("strong", {
        class: "link",
        onclick: () => openChallenge(challenge.id)
      }, challenge.title),
      el(
        "span", {
          class: "meta"
        },
        ` · ${DIFFICULTY[challenge.difficulty] ?? challenge.difficulty} · ${challenge.points} XP · ${
          challenge.category_name
        } · автор: ${challenge.author.username} · розв'язків: ${challenge.solves}`
      ),
      el("br"),
      el("span", {
        class: `status ${challenge.status}`
      }, STATUS[challenge.status] ?? challenge.status),
      challenge.is_private ? el("span", {
        class: "badge private"
      }, "PRIVATE") : null
    ),
    el("div", {
      class: "row-actions"
    }, ...buttons)
  );
}

function renderList(list, counter, challenges, buttonsFor, emptyText) {
  list.replaceChildren(...challenges.map((c) => row(c, buttonsFor(c))));
  if (challenges.length === 0) list.append(emptyItem(emptyText));
  document.getElementById(counter).textContent = `[${challenges.length}]`;
}

/* ---------- actions ---------- */

async function setStatus(challenge, status, okText) {
  print(`PATCH /challenges/${challenge.id}/status/ {"status": "${status}"}`);
  try {
    await api(`/challenges/${challenge.id}/status/`, {
      method: "PATCH",
      body: {
        status
      }
    });
    print(okText);
    await refreshLists();
  } catch (error) {
    print(errorText(error), "err");
  }
}

async function removeChallenge(challenge) {
  if (!confirm(`Стерти «${challenge.title}»? Це незворотно, як rm -rf /.`)) return;
  print(`DELETE /challenges/${challenge.id}/`);
  try {
    await api(`/challenges/${challenge.id}/`, {
      method: "DELETE"
    });
    print("Експлойт стерто. Доказів немає. (Логи сервера з вами не згодні.)");
    await refreshLists();
  } catch (error) {
    print(errorText(error), "err");
  }
}

function myButtons(challenge) {
  const buttons = [];
  if (challenge.status === "draft" || challenge.status === "rejected") {
    buttons.push(
      actionButton("На рев'ю", () => setStatus(challenge, "review", "Відправлено Раді. Чекайте вердикту."))
    );
  }
  // автор видаляє лише чернетку чи відхилену; опубліковану — тільки адмін (бо в ній уже чужі бали)
  if (me.is_staff || challenge.status === "draft" || challenge.status === "rejected") {
    buttons.push(actionButton("Стерти", () => removeChallenge(challenge), "danger"));
  }
  return buttons;
}

function reviewButtons(challenge) {
  return [
    actionButton("Схвалити", () =>
      setStatus(challenge, "active", "Схвалено. Експлойт випущено в дику природу.")
    ),
    actionButton(
      "Відхилити",
      () => setStatus(challenge, "rejected", "Відхилено. Автор отримав бан на 5 хвилин (ні)."),
      "danger"
    ),
  ];
}

async function loadMine() {
  try {
    const page = await api(`/challenges/?author=${me.id}&page_size=100`);
    renderList(myList, "my-count", page.results, myButtons, "Порожньо. Час щось зламати.");
  } catch (error) {
    print(errorText(error), "err");
  }
}

async function loadReview() {
  try {
    const page = await api("/challenges/?status=review&page_size=100&ordering=created_at");
    renderList(reviewList, "review-count", page.results, reviewButtons, "Черга порожня. Рада відпочиває.");
  } catch (error) {
    print(errorText(error), "err");
  }
}

function refreshLists() {
  return Promise.all([loadMine(), me.is_staff ? loadReview() : null]);
}

/* ---------- categories ---------- */

async function removeCategory(category) {
  print(`DELETE /categories/${category.id}/`);
  try {
    await api(`/categories/${category.id}/`, {
      method: "DELETE"
    });
    print(`Категорію «${category.name}» стерто.`);
    await loadCategories();
  } catch (error) {
    print(errorText(error), "err");
  }
}

async function loadCategories() {
  try {
    const categories = await loadCategoryOptions(challengeForm.elements.category);
    if (categories.length === 0) {
      print("Категорій ще немає — попросіть адміна створити хоча б одну.", "warn");
    }
    if (me.is_staff) {
      categoryList.replaceChildren(
        ...categories.map((category) =>
          el(
            "li", {
              class: "row"
            },
            el("span", {}, category.name),
            el("div", {
              class: "row-actions"
            }, actionButton("Стерти", () => removeCategory(category), "danger"))
          )
        )
      );
      if (categories.length === 0) categoryList.append(emptyItem("Жодної категорії. Хаос."));
    }
  } catch (error) {
    print(errorText(error), "err");
  }
}

/* ---------- forms ---------- */

challengeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showFieldErrors(challengeForm);
  const values = formValues(challengeForm);
  print("POST /challenges/ (флаг у логи не пишемо, ми ж не дилетанти)");
  try {
    const challenge = await api("/challenges/", {
      method: "POST",
      body: {
        ...values,
        category: Number(values.category),
        points: Number(values.points),
        is_private: challengeForm.elements.is_private.checked,
      },
    });
    print(`«${challenge.title}» залито як чернетку. Надішліть її на рев'ю, коли буде готово.`);
    challengeForm.reset();
    await loadMine();
  } catch (error) {
    showFieldErrors(challengeForm, error.data?.fields);
    print(errorText(error), "err");
  }
});

categoryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showFieldErrors(categoryForm);
  print("POST /categories/");
  try {
    const category = await api("/categories/", {
      method: "POST",
      body: formValues(categoryForm)
    });
    print(`Категорію «${category.name}» створено.`);
    categoryForm.reset();
    await loadCategories();
  } catch (error) {
    showFieldErrors(categoryForm, error.data?.fields);
    print(errorText(error), "err");
  }
});

document.addEventListener("challenge-solved", refreshLists);

/* ---------- start ---------- */

async function start() {
  showFlash();
  me = await initNav();
  if (!me) {
    print("Не вдалося дізнатися, хто ви. Мейнфрейм мовчить.", "err");
    return;
  }

  document.getElementById("greeting").textContent = `Вітаю, агенте ${me.username}. Рівень допуску: ${
    me.is_staff ? "РАДА АНОНІМУСІВ (admin)" : "рядовий хакер"
  }.`;
  document.getElementById("admin").hidden = !me.is_staff;

  await Promise.all([loadCategories(), refreshLists()]);
}

if (isLoggedIn()) start();