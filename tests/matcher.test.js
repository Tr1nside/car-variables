import { test } from "node:test";
import assert from "node:assert/strict";
import { passesHardFilters, recommend, scoreModel } from "../src/matcher.js";
import { createTournament } from "../src/tournament.js";

const cheapCity = {
  id: "cheap-city",
  brand: "Toyota",
  model: "Vitz",
  generation: "XP90",
  years: "2005-2010",
  price_rub: { min: 200000, max: 300000 },
  fuel_l_per_100km: { city: 6.5, highway: 4.8 },
  transmissions: ["CVT"],
  drive: "FWD",
  ground_clearance_mm: 135,
  suspension_comfort: 4,
  usage: ["city"],
  first_car_friendly: true,
  reliability: 5,
  parts_availability: 5,
  typical_issues: [],
  photos: [],
};

const roomyHighway = {
  id: "roomy-highway",
  brand: "Subaru",
  model: "Impreza",
  generation: "GH",
  years: "2007-2011",
  price_rub: { min: 350000, max: 500000 },
  fuel_l_per_100km: { city: 11.0, highway: 7.0 },
  transmissions: ["manual"],
  drive: "AWD",
  ground_clearance_mm: 190,
  suspension_comfort: 3,
  usage: ["highway", "family"],
  first_car_friendly: false,
  reliability: 3,
  parts_availability: 3,
  typical_issues: [],
  photos: [],
};

test("бюджет отсекает модели дороже максимума", () => {
  assert.equal(passesHardFilters(cheapCity, { budget: 200000 }), true);
  assert.equal(passesHardFilters(roomyHighway, { budget: 300000 }), false);
});

test("автомат включает вариатор, механика его не включает", () => {
  assert.equal(passesHardFilters(cheapCity, { transmission: "automatic" }), true);
  assert.equal(passesHardFilters(cheapCity, { transmission: "manual" }), false);
  assert.equal(passesHardFilters(roomyHighway, { transmission: "any" }), true);
});

test("расход в городе отсекает прожорливые модели", () => {
  assert.equal(passesHardFilters(cheapCity, { fuel: 7 }), true);
  assert.equal(passesHardFilters(roomyHighway, { fuel: 9 }), false);
});

test("полный привод обязателен, если выбран", () => {
  assert.equal(passesHardFilters(roomyHighway, { drive: "awd" }), true);
  assert.equal(passesHardFilters(cheapCity, { drive: "awd" }), false);
  assert.equal(passesHardFilters(cheapCity, { drive: "any" }), true);
});

test("бездорожье требует клиренс от 170 мм", () => {
  assert.equal(passesHardFilters(roomyHighway, { road: "offroad" }), true);
  assert.equal(passesHardFilters(cheapCity, { road: "offroad" }), false);
  assert.equal(passesHardFilters(cheapCity, { road: "rough" }), true);
});

test("неизвестные значения не отсекают модель по расходу и отсекают на бездорожье", () => {
  const unknown = {
    ...cheapCity,
    fuel_l_per_100km: { city: null, highway: null },
    ground_clearance_mm: null,
    suspension_comfort: null,
    parts_availability: null,
    reliability: null,
  };
  assert.equal(passesHardFilters(unknown, { fuel: 7 }), true);
  assert.equal(passesHardFilters(unknown, { road: "offroad" }), false);
  assert.deepEqual(scoreModel(unknown, { road: "rough", priority: "parts" }), { score: 0, reasons: [] });
});

test("пустые ответы не ограничивают выдачу", () => {
  assert.equal(passesHardFilters(roomyHighway, {}), true);
});

test("баллы учитывают сценарий и приоритет", () => {
  const { score, reasons } = scoreModel(cheapCity, {
    city_share: "city",
    purpose: "first",
    priority: "parts",
  });
  assert.equal(score, 2 + 2 + 5);
  assert.equal(reasons.length, 3);
});

test("плохие дороги повышают вес клиренса и мягкой подвески", () => {
  const smooth = scoreModel(roomyHighway, { road: "smooth" });
  const rough = scoreModel(roomyHighway, { road: "rough" });
  assert.equal(smooth.score, 0);
  assert.equal(rough.score, 3 + 190 / 50);
});

test("recommend сортирует по баллу и затем по цене", () => {
  const result = recommend([roomyHighway, cheapCity], { city_share: "city" });
  assert.deepEqual(
    result.map((item) => item.model.id),
    ["cheap-city", "roomy-highway"],
  );
});

test("recommend возвращает не больше limit моделей", () => {
  const result = recommend([cheapCity, roomyHighway], {}, 1);
  assert.equal(result.length, 1);
});

test("recommend возвращает пустой список, если фильтры никому не подходят", () => {
  assert.deepEqual(recommend([roomyHighway], { budget: 200000 }), []);
});

test("турнир: пустой список участников запрещён", () => {
  assert.throws(() => createTournament([]));
});

test("турнир: один участник сразу становится победителем", () => {
  const tournament = createTournament(["a"]);
  assert.equal(tournament.currentPair(), null);
  assert.equal(tournament.champion(), "a");
});

test("турнир: выбор побеждает в паре и проходит в следующий раунд", () => {
  const tournament = createTournament(["a", "b", "c", "d"]);
  assert.deepEqual(tournament.currentPair(), ["a", "b"]);
  tournament.pick(1);
  assert.deepEqual(tournament.currentPair(), ["c", "d"]);
  tournament.pick(0);
  assert.deepEqual(tournament.currentPair(), ["b", "c"]);
  tournament.pick(0);
  assert.equal(tournament.champion(), "b");
});

test("турнир: при нечётном числе последний участник проходит без пары", () => {
  const tournament = createTournament(["a", "b", "c"]);
  tournament.pick(0);
  assert.deepEqual(tournament.currentPair(), ["c", "a"]);
  tournament.pick(0);
  assert.equal(tournament.champion(), "c");
});

test("турнир: некорректный выбор и выбор после завершения отклоняются", () => {
  const tournament = createTournament(["a", "b"]);
  assert.throws(() => tournament.pick(2));
  tournament.pick(0);
  assert.throws(() => tournament.pick(0));
});
