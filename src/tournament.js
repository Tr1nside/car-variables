/**
 * Олимпийская сетка на выбывание: в каждой паре побеждает тот, кого выбрал пользователь.
 * Если в раунде нечётное число участников, последний проходит без пары.
 */
export function createTournament(entries) {
  if (entries.length === 0) {
    throw new Error("Для турнира нужен хотя бы один участник");
  }

  let round = [];
  let winners = [];
  let pairIndex = 0;
  let champion = null;

  function startRound(list) {
    if (list.length === 1) {
      champion = list[0];
      return;
    }
    round = list;
    pairIndex = 0;
    winners = round.length % 2 === 1 ? [round[round.length - 1]] : [];
  }

  startRound(entries);

  return {
    currentPair() {
      if (champion !== null) {
        return null;
      }
      return [round[pairIndex * 2], round[pairIndex * 2 + 1]];
    },
    pick(side) {
      if (champion !== null) {
        throw new Error("Турнир уже завершён");
      }
      if (side !== 0 && side !== 1) {
        throw new Error("Выбор должен быть 0 или 1");
      }
      winners.push(round[pairIndex * 2 + side]);
      pairIndex += 1;
      if (pairIndex === Math.floor(round.length / 2)) {
        startRound(winners);
      }
    },
    champion() {
      return champion;
    },
  };
}
