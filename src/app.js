import { recommend } from "./matcher.js";
import { createTournament } from "./tournament.js";

const RESULT_SIZE = 3;
const ADVANCE_DELAY_MS = 500;

const root = document.querySelector("#app");

const state = {
  questions: [],
  models: [],
  view: "question",
  step: 0,
  answers: {},
  candidates: [],
  tournament: null,
  advancing: false,
};

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Не удалось загрузить ${path}`);
  }
  return response.json();
}

function createNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createButton(label, variant, onClick) {
  const button = createNode("button", `btn ${variant}`, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function formatModelTitle(model) {
  return `${model.brand} ${model.model}, ${model.generation}`;
}

function formatValue(value) {
  return value === null ? "—" : String(value);
}

function formatPrice({ price_rub: { min, max } }) {
  const from = min.toLocaleString("ru-RU");
  const to = max.toLocaleString("ru-RU");
  return min === max ? `${from} ₽` : `${from}–${to} ₽`;
}

function renderShell(content, progress) {
  const header = createNode("header", "topbar");
  header.append(createNode("span", "brand", "Подбор машины"));

  if (progress !== null) {
    const track = createNode("div", "progress");
    const fill = createNode("div", "progress-fill");
    fill.style.width = `${Math.round(progress * 100)}%`;
    track.append(fill);
    header.append(track);
  }

  root.replaceChildren(header, content);
}

function choose(questionId, value, button) {
  if (state.advancing) {
    return;
  }
  state.answers[questionId] = value;
  state.advancing = true;
  button.classList.add("selected");

  setTimeout(() => {
    state.advancing = false;
    if (state.step < state.questions.length - 1) {
      state.step += 1;
      render();
    } else {
      finishSurvey();
    }
  }, ADVANCE_DELAY_MS);
}

function goBack() {
  if (state.advancing || state.step === 0) {
    return;
  }
  state.step -= 1;
  render();
}

function finishSurvey() {
  state.candidates = recommend(state.models, state.answers, RESULT_SIZE);
  state.view = "results";
  render();
}

function editAnswers() {
  state.view = "question";
  state.step = state.questions.length - 1;
  render();
}

function restart() {
  state.view = "question";
  state.step = 0;
  state.answers = {};
  state.candidates = [];
  state.tournament = null;
  render();
}

function showResults() {
  state.view = "results";
  render();
}

function startTournament() {
  state.tournament = createTournament(state.candidates);
  state.view = "tournament";
  render();
}

function renderQuestion() {
  const question = state.questions[state.step];
  const total = state.questions.length;
  const screen = createNode("section", "screen");

  screen.append(createNode("p", "counter", `Вопрос ${state.step + 1} из ${total}`));
  screen.append(createNode("h1", "question-title", question.text));

  const options = createNode("div", "options");
  for (const option of question.options) {
    const button = createButton(option.label, "option", () => choose(question.id, option.value, button));
    if (state.answers[question.id] === option.value) {
      button.classList.add("selected");
    }
    options.append(button);
  }
  screen.append(options);

  if (state.step > 0) {
    const back = createButton("← Назад", "ghost back", goBack);
    screen.append(back);
  }

  renderShell(screen, state.step / total);
}

function renderChips(reasons) {
  const list = createNode("ul", "chips");
  for (const reason of reasons) {
    list.append(createNode("li", "chip", reason));
  }
  return list;
}

function renderCandidateCard({ model, reasons }, rank) {
  const card = createNode("li", "card");
  card.append(
    createNode("span", "rank", `#${rank}`),
    createNode("h2", "card-title", formatModelTitle(model)),
    createNode("p", "price", formatPrice(model)),
    createNode(
      "p",
      "meta",
      `Расход: ${formatValue(model.fuel_l_per_100km.city)} л в городе, ${formatValue(model.fuel_l_per_100km.highway)} л на трассе, клиренс ${formatValue(model.ground_clearance_mm)} мм`,
    ),
    renderChips(reasons),
    createNode("p", "issues", `Типичные проблемы: ${model.typical_issues.join(", ") || "нет данных"}`),
  );
  return card;
}

function renderResults() {
  const screen = createNode("section", "screen");
  screen.append(createNode("h1", "question-title", "Твой шортлист"));

  if (state.candidates.length === 0) {
    screen.append(
      createNode("p", "lead", "Ничего не подошло под такие ограничения. Попробуй поднять бюджет или смягчить фильтры."),
    );
  } else {
    const list = createNode("ol", "cards");
    state.candidates.forEach((candidate, index) => {
      list.append(renderCandidateCard(candidate, index + 1));
    });
    screen.append(list);
  }

  const actions = createNode("div", "actions");
  if (state.candidates.length >= 2) {
    actions.append(createButton("Турнир по внешке", "primary", startTournament));
  }
  actions.append(createButton("Изменить ответы", "ghost", editAnswers));
  actions.append(createButton("Начать заново", "ghost", restart));
  screen.append(actions);

  renderShell(screen, null);
}

function renderMedia(model) {
  if (model.photos.length === 0) {
    const placeholder = createNode("div", "media placeholder");
    placeholder.append(
      createNode("span", "placeholder-brand", model.brand),
      createNode("span", "placeholder-text", "фото скоро"),
    );
    return placeholder;
  }

  const gallery = createNode("div", "media");
  for (const photo of model.photos) {
    const image = createNode("img");
    image.src = photo;
    image.alt = formatModelTitle(model);
    image.loading = "lazy";
    gallery.append(image);
  }
  return gallery;
}

function renderHalf(item, side) {
  const half = createNode("button", "half");
  half.type = "button";
  half.append(renderMedia(item.model), createNode("h2", "half-title", formatModelTitle(item.model)));
  half.addEventListener("click", () => {
    state.tournament.pick(side);
    render();
  });
  return half;
}

function renderChampion(item) {
  const screen = createNode("section", "champion");
  screen.append(
    createNode("p", "counter", "Победитель по внешке"),
    renderMedia(item.model),
    createNode("h2", "question-title", formatModelTitle(item.model)),
    createNode("p", "price", formatPrice(item.model)),
  );

  const actions = createNode("div", "actions");
  actions.append(
    createButton("К результатам", "primary", showResults),
    createButton("Начать заново", "ghost", restart),
  );
  screen.append(actions);
  root.replaceChildren(screen);
}

function renderTournament() {
  const champion = state.tournament.champion();
  if (champion !== null) {
    renderChampion(champion);
    return;
  }

  const [left, right] = state.tournament.currentPair();
  const screen = createNode("section", "tournament");

  const top = createNode("div", "tournament-top");
  top.append(
    createNode("p", "tournament-hint", "Какая машина нравится больше? Нажми на её половину"),
    createButton("К результатам", "ghost small", showResults),
  );

  const arena = createNode("div", "arena");
  arena.append(renderHalf(left, 0), renderHalf(right, 1));

  screen.append(top, arena);
  root.replaceChildren(screen);
}

function render() {
  if (state.view === "question") {
    renderQuestion();
  } else if (state.view === "results") {
    renderResults();
  } else {
    renderTournament();
  }
}

async function start() {
  try {
    const [questionsData, modelsData] = await Promise.all([
      loadJson("data/questions.json"),
      loadJson("data/models.json"),
    ]);
    state.questions = questionsData.questions;
    state.models = modelsData.models;
    render();
  } catch (error) {
    root.replaceChildren(createNode("p", "error", error.message));
  }
}

start();
