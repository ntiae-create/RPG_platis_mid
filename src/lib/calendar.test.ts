/**
 * Calendário de Platis (26/12/2026): ano de 333 dias, 4 pares de
 * meses de 41 dias, feriados entre os pares e Dia do Colapso.
 *
 *   node --experimental-strip-types --test src/lib/calendar.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_HOLIDAYS,
  ALL_MONTHS,
  DAYS_PER_MONTH,
  DAYS_PER_YEAR,
  advancePlatisDate,
  dayOfYearForHoliday,
  dayOfYearForMonthDay,
  formatPlatisDate,
  formatPlatisDay,
  isPlatisDate,
  platisDayInfo,
} from "../data/calendar.ts";

test("ano de 333 dias: 8 meses de 41 + 5 dias de fora", () => {
  assert.equal(DAYS_PER_YEAR, 333);
  assert.equal(ALL_MONTHS.length, 8);
  assert.equal(ALL_HOLIDAYS.length, 5);
  assert.equal(ALL_MONTHS.length * DAYS_PER_MONTH + ALL_HOLIDAYS.length, 333);
});

test("meses na ordem dos pares do Jota", () => {
  assert.deepEqual(
    ALL_MONTHS.map((m) => m.name),
    [
      "RaitzVoz",
      "Wolflitz",
      "DevoraZol",
      "Sombranecro",
      "Trovestas",
      "Abraçamar",
      "Asanegra",
      "CervFonts",
    ],
  );
  assert.deepEqual(
    ALL_HOLIDAYS.map((h) => h.name),
    [
      "Noite da Teia",
      "Fome do Inverno",
      "Morte Alada",
      "Coração Pesado",
      "Dia do Colapso",
    ],
  );
});

test("primeiro par e primeiro feriado", () => {
  assert.deepEqual(platisDayInfo(1), {
    kind: "month",
    month: ALL_MONTHS[0],
    day: 1,
    pairIndex: 0,
  });
  const lastOfFirst = platisDayInfo(41);
  assert.equal(lastOfFirst.kind, "month");
  if (lastOfFirst.kind === "month") {
    assert.equal(lastOfFirst.month.name, "RaitzVoz");
    assert.equal(lastOfFirst.day, 41);
  }
  const firstOfSecond = platisDayInfo(42);
  assert.equal(firstOfSecond.kind, "month");
  if (firstOfSecond.kind === "month") {
    assert.equal(firstOfSecond.month.name, "Wolflitz");
    assert.equal(firstOfSecond.day, 1);
  }
  const holiday = platisDayInfo(83);
  assert.equal(holiday.kind, "holiday");
  if (holiday.kind === "holiday") {
    assert.equal(holiday.holiday.name, "Noite da Teia");
  }
  const nextPair = platisDayInfo(84);
  assert.equal(nextPair.kind, "month");
  if (nextPair.kind === "month") {
    assert.equal(nextPair.month.name, "DevoraZol");
    assert.equal(nextPair.day, 1);
  }
});

test("trevas e luz nunca se separam: nenhum feriado entre o par", () => {
  // DevoraZol vai de 84 a 124 e Sombranecro de 125 a 165, colados.
  const lastDark = platisDayInfo(124);
  const firstLight = platisDayInfo(125);
  assert.equal(lastDark.kind, "month");
  assert.equal(firstLight.kind, "month");
  if (lastDark.kind === "month" && firstLight.kind === "month") {
    assert.equal(lastDark.month.name, "DevoraZol");
    assert.equal(lastDark.day, 41);
    assert.equal(firstLight.month.name, "Sombranecro");
    assert.equal(firstLight.day, 1);
  }
});

test("fim do ano: Coração Pesado e Dia do Colapso", () => {
  const heart = platisDayInfo(332);
  assert.equal(heart.kind, "holiday");
  if (heart.kind === "holiday") {
    assert.equal(heart.holiday.name, "Coração Pesado");
  }
  const collapse = platisDayInfo(333);
  assert.equal(collapse.kind, "holiday");
  if (collapse.kind === "holiday") {
    assert.equal(collapse.holiday.name, "Dia do Colapso");
    assert.equal(collapse.pairIndex, null);
  }
});

test("avançar um dia atravessa feriado e vira o ano", () => {
  assert.deepEqual(advancePlatisDate({ year: 1, dayOfYear: 82 }), {
    year: 1,
    dayOfYear: 83,
  });
  assert.deepEqual(advancePlatisDate({ year: 1, dayOfYear: 83 }), {
    year: 1,
    dayOfYear: 84,
  });
  assert.deepEqual(advancePlatisDate({ year: 1, dayOfYear: 333 }), {
    year: 2,
    dayOfYear: 1,
  });
  assert.deepEqual(advancePlatisDate({ year: 3, dayOfYear: 1 }, 333), {
    year: 4,
    dayOfYear: 1,
  });
  assert.deepEqual(advancePlatisDate({ year: 2, dayOfYear: 1 }, -1), {
    year: 1,
    dayOfYear: 333,
  });
});

test("dia do ano a partir de mês/dia e de feriado", () => {
  assert.equal(dayOfYearForMonthDay("raitzvoz", 1), 1);
  assert.equal(dayOfYearForMonthDay("wolflitz", 41), 82);
  assert.equal(dayOfYearForMonthDay("devorazol", 12), 95);
  assert.equal(dayOfYearForMonthDay("cervfonts", 41), 331);
  assert.equal(dayOfYearForMonthDay("cervfonts", 42), null);
  assert.equal(dayOfYearForMonthDay("inexistente", 1), null);
  assert.equal(dayOfYearForHoliday("noite-da-teia"), 83);
  assert.equal(dayOfYearForHoliday("fome-do-inverno"), 166);
  assert.equal(dayOfYearForHoliday("morte-alada"), 249);
  assert.equal(dayOfYearForHoliday("coracao-pesado"), 332);
  assert.equal(dayOfYearForHoliday("dia-do-colapso"), 333);
  assert.equal(dayOfYearForHoliday("inexistente"), null);
});

test("formatação da data do mundo", () => {
  assert.equal(formatPlatisDay({ year: 1, dayOfYear: 95 }), "12 de DevoraZol");
  assert.equal(formatPlatisDay({ year: 1, dayOfYear: 83 }), "Noite da Teia");
  assert.equal(
    formatPlatisDate({ year: 2, dayOfYear: 333 }),
    "Dia do Colapso · Ano 2",
  );
});

test("validação de data recebida de outro aparelho", () => {
  assert.equal(isPlatisDate({ year: 1, dayOfYear: 1 }), true);
  assert.equal(isPlatisDate({ year: 5, dayOfYear: 333 }), true);
  assert.equal(isPlatisDate({ year: 0, dayOfYear: 1 }), false);
  assert.equal(isPlatisDate({ year: 1, dayOfYear: 334 }), false);
  assert.equal(isPlatisDate({ year: 1 }), false);
  assert.equal(isPlatisDate(null), false);
  assert.equal(isPlatisDate("12 de DevoraZol"), false);
});
