import { recommend } from "./matcher.js";
import { createTournament } from "./tournament.js";

const TOURNAMENT_SIZE = 8;
const RESULT_SIZE = 3;

const form = document.querySelector("#survey");
const resultSection = document.querySelector("#result");
const tournamentSection = document.querySelector("#tournament");
const statusLine = document.querySelector("#status");

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Не удалось загрузить ${path}`);
  }
  return response.json();
}

function renderQuestions(questions) {
  for (const question of questions) {
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = question.text;
    fieldset.append(legend);

    question.options.forEach((option, index) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = question.id;
      input.value = String(index);
      label.append(input, ` ${option.label}`);
      fieldset.append(label);
    });

    form.append(fieldset);
  }

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = "Подобрать";
  form.append(submit);
}

function collectAnswers(questions) {
  const answers = {};
  for (const question of questions) {
    const checked = form.querySelector(`input[name="${question.id}"]:checked`);
    if (!checked) {
      return null;
    }
    answers[question.id] = question.options[Number(checked.value)].value;
  }
  return answers;
}

function formatModelTitle(model) {
  return `${model.brand} ${model.model} ${model.generation} (${model.years})`;
}

function renderItem({ model, reasons }) {
  const item = document.createElement("li");

  const title = document.createElement("h3");
  title.textContent = formatModelTitle(model);

  const price = document.createElement("p");
  price.textContent = `Цена: ${model.price_rub.min.toLocaleString("ru-RU")}–${model.price_rub.max.toLocaleString("ru-RU")} ₽`;

  const fuel = document.createElement("p");
  fuel.textContent = `Расход: ${model.fuel_l_per_100km.city} л в городе, ${model.fuel_l_per_100km.highway} л на трассе`;

  const reasonList = document.createElement("ul");
  for (const reason of reasons) {
    const reasonItem = document.createElement("li");
    reasonItem.textContent = reason;
    reasonList.append(reasonItem);
  }

  const issues = document.createElement("p");
  issues.textContent = `Типичные проблемы: ${model.typical_issues.join(", ")}`;

  item.append(title, price, fuel, reasonList, issues);
  return item;
}

function renderTournamentButton(candidates, answers) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Турнир по внешке";
  button.addEventListener("click", () => {
    tournamentSection.hidden = false;
    startTournament(candidates, answers);
  });
  return button;
}

function renderResults(recommendations, candidates, answers) {
  resultSection.replaceChildren();
  resultSection.hidden = false;

  const heading = document.createElement("h2");
  heading.textContent = "Подходящие модели";
  resultSection.append(heading);

  if (recommendations.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Ничего не подошло под такие ограничения. Попробуй поднять бюджет или смягчить фильтры.";
    resultSection.append(empty);
    return;
  }

  const list = document.createElement("ol");
  for (const recommendation of recommendations.slice(0, RESULT_SIZE)) {
    list.append(renderItem(recommendation));
  }
  resultSection.append(list);

  if (candidates.length >= 2) {
    resultSection.append(renderTournamentButton(candidates, answers));
  }
}

function renderSide(item, side, onPick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "side";
  button.addEventListener("click", () => onPick(side));

  for (const photo of item.model.photos) {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = formatModelTitle(item.model);
    image.loading = "lazy";
    button.append(image);
  }

  const caption = document.createElement("p");
  caption.textContent = formatModelTitle(item.model);
  button.append(caption);

  return button;
}

function renderTournamentStep(tournament, candidates, answers) {
  tournamentSection.replaceChildren();

  const heading = document.createElement("h2");
  const champion = tournament.champion();

  if (champion !== null) {
    heading.textContent = "Победитель по внешке";
    tournamentSection.append(heading, renderItem(champion));
    tournamentSection.append(renderTournamentButton(candidates, answers));
    return;
  }

  heading.textContent = "Какая машина нравится больше? Нажми на её половину экрана.";
  tournamentSection.append(heading);

  const [left, right] = tournament.currentPair();
  const arena = document.createElement("div");
  arena.className = "arena";
  const onPick = (side) => {
    tournament.pick(side);
    renderTournamentStep(tournament, candidates, answers);
  };
  arena.append(renderSide(left, 0, onPick), renderSide(right, 1, onPick));
  tournamentSection.append(arena);
}

function startTournament(candidates, answers) {
  const tournament = createTournament(candidates);
  renderTournamentStep(tournament, candidates, answers);
}

async function start() {
  try {
    const [questionsData, modelsData] = await Promise.all([
      loadJson("data/questions.json"),
      loadJson("data/models.json"),
    ]);
    const { questions } = questionsData;
    const { models } = modelsData;

    renderQuestions(questions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const answers = collectAnswers(questions);
      if (answers === null) {
        statusLine.textContent = "Ответь на все вопросы.";
        return;
      }
      statusLine.textContent = "";
      tournamentSection.hidden = true;
      const candidates = recommend(models, answers, TOURNAMENT_SIZE);
      renderResults(candidates, candidates, answers);
    });
  } catch (error) {
    statusLine.textContent = error.message;
  }
}

start();
