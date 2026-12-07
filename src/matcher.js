const TRANSMISSION_TYPES = {
  automatic: ["automatic", "CVT"],
  manual: ["manual"],
};

const OFFROAD_MIN_CLEARANCE_MM = 170;

const USAGE_LABELS = {
  city: "подходит для города",
  mixed: "подходит и для города, и для трассы",
  highway: "подходит для трассы",
};

/**
 * Жёсткие фильтры: модель отбрасывается, если не проходит хотя бы один из них.
 * Ответы, которых нет в `answers`, фильтр не ограничивают.
 */
export function passesHardFilters(model, answers) {
  if (answers.budget !== undefined && model.price_rub.min > answers.budget) {
    return false;
  }

  if (answers.transmission !== undefined && answers.transmission !== "any") {
    const allowed = TRANSMISSION_TYPES[answers.transmission] ?? [];
    if (!model.transmissions.some((type) => allowed.includes(type))) {
      return false;
    }
  }

  if (answers.fuel !== undefined && model.fuel_l_per_100km.city > answers.fuel) {
    return false;
  }

  if (answers.drive === "awd" && model.drive !== "AWD") {
    return false;
  }

  if (answers.road === "offroad" && model.ground_clearance_mm < OFFROAD_MIN_CLEARANCE_MM) {
    return false;
  }

  return true;
}

/**
 * Веса: чем выше сумма, тем лучше модель подходит под ответы.
 * Возвращает итоговый балл и причины, которые показываются пользователю.
 */
export function scoreModel(model, answers) {
  let score = 0;
  const reasons = [];

  if (answers.city_share !== undefined && model.usage.includes(answers.city_share)) {
    score += 2;
    reasons.push(USAGE_LABELS[answers.city_share]);
  }

  if (answers.road === "rough" || answers.road === "offroad") {
    score += model.suspension_comfort + model.ground_clearance_mm / 50;
    reasons.push(`клиренс ${model.ground_clearance_mm} мм, подвеска ${model.suspension_comfort} из 5 по мягкости`);
  }

  if (answers.purpose === "family" && model.usage.includes("family")) {
    score += 2;
    reasons.push("просторная для семьи");
  }

  if (answers.purpose === "first" && model.first_car_friendly) {
    score += 2;
    reasons.push("подходит для первой машины");
  }

  if (answers.priority === "reliability") {
    score += model.reliability;
    reasons.push(`надёжность ${model.reliability} из 5`);
  }

  if (answers.priority === "parts") {
    score += model.parts_availability;
    reasons.push(`запчасти: доступность ${model.parts_availability} из 5`);
  }

  return { score, reasons };
}

/**
 * Возвращает до `limit` моделей, прошедших жёсткие фильтры, отсортированных по баллу.
 * При равном балле дешевле модель идёт выше.
 */
export function recommend(models, answers, limit = 3) {
  return models
    .filter((model) => passesHardFilters(model, answers))
    .map((model) => ({ model, ...scoreModel(model, answers) }))
    .sort((a, b) => b.score - a.score || a.model.price_rub.min - b.model.price_rub.min)
    .slice(0, limit);
}
