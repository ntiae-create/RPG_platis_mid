import type { AffinityId } from "./types";

/**
 * Calendário de Platis (desenho do Jota, fechado em 26/12/2026).
 *
 * Ano de 333 dias: 4 pares de meses de 41 dias (328) + 5 dias fora
 * do calendário. Os meses andam em pares de afinidades opostas e os
 * pares nunca se separam; entre um par e outro entra um feriado, e o
 * Dia do Colapso fecha o ano.
 *
 * Os meses NÃO levam o nome das bestas — o nome vem da mitologia de
 * cada uma (ver `note`). Semanas não foram decididas: não há dias
 * da semana aqui.
 */

export type PlatisMonth = {
  id: string;
  name: string;
  affinityId: AffinityId;
  affinityLabel: string;
  color: string;
  /** A mitologia por trás do nome do mês. */
  note: string;
};

export type PlatisHoliday = {
  id: string;
  name: string;
  /** O Boss por trás do feriado. */
  note: string;
};

export const DAYS_PER_MONTH = 41;
export const DAYS_PER_YEAR = 333;

/** Dias de um bloco do ano: 2 meses + 1 feriado. */
const DAYS_PER_PAIR_BLOCK = DAYS_PER_MONTH * 2 + 1; // 83

export const MONTH_PAIRS: [PlatisMonth, PlatisMonth][] = [
  [
    {
      id: "raitzvoz",
      name: "RaitzVoz",
      affinityId: "magico",
      affinityLabel: "Magia",
      color: "#a678e8",
      note: "Ratatoskr, o esquilo que carrega palavras entre a águia da copa e o dragão da raiz da Árvore do Mundo.",
    },
    {
      id: "wolflitz",
      name: "Wolflitz",
      affinityId: "fisico",
      affinityLabel: "Força física",
      color: "#c97b4a",
      note: "Fenrir, o lobo gigante preso pela corrente Gleipnir — até o dia em que ela arrebentar.",
    },
  ],
  [
    {
      id: "devorazol",
      name: "DevoraZol",
      affinityId: "trevas",
      affinityLabel: "Trevas",
      color: "#6b5b95",
      note: "Skoll, o lobo que caça o sol. Quando ele alcança, o dia escurece.",
    },
    {
      id: "sombranecro",
      name: "Sombranecro",
      affinityId: "luz",
      affinityLabel: "Luz",
      color: "#f2d38a",
      note: "Hati, o lobo que caça a lua pelo céu.",
    },
  ],
  [
    {
      id: "trovestas",
      name: "Trovestas",
      affinityId: "fogo",
      affinityLabel: "Fogo",
      color: "#e85d3d",
      note: "Raiju, a besta do trovão, companheira do deus da tempestade.",
    },
    {
      id: "abracamar",
      name: "Abraçamar",
      affinityId: "agua",
      affinityLabel: "Água",
      color: "#5b8fd6",
      note: "Jormungard, a serpente que abraça o oceano inteiro mordendo a própria cauda.",
    },
  ],
  [
    {
      id: "asanegra",
      name: "Asanegra",
      affinityId: "vento",
      affinityLabel: "Vento",
      color: "#7fd4c1",
      note: "Hræsvelgr, a águia gigante no fim do mundo: o vento nasce do bater das asas dela.",
    },
    {
      id: "cervfonts",
      name: "CervFonts",
      affinityId: "terra",
      affinityLabel: "Terra",
      color: "#9ab86a",
      note: "Eikthyrnir, o cervo sobre o telhado de Valhalla: dos chifres dele pinga a água que vira todos os rios.",
    },
  ],
];

/** Feriado que entra depois de cada par (mesmo índice do par). */
export const HOLIDAYS_AFTER_PAIR: PlatisHoliday[] = [
  {
    id: "noite-da-teia",
    name: "Noite da Teia",
    note: "Tsuchigumo, a aranha gigante da terra.",
  },
  {
    id: "fome-do-inverno",
    name: "Fome do Inverno",
    note: "Wendigo, o espírito da fome e do inverno.",
  },
  {
    id: "morte-alada",
    name: "Morte Alada",
    note: "Camazotz, o morcego da morte.",
  },
  {
    id: "coracao-pesado",
    name: "Coração Pesado",
    note: "Ammit, a devoradora de corações no julgamento dos mortos.",
  },
];

/** Último dia do ano, fora do calendário. */
export const DIA_DO_COLAPSO: PlatisHoliday = {
  id: "dia-do-colapso",
  name: "Dia do Colapso",
  note: "Fecha o ano, fora do calendário.",
};

export const ALL_MONTHS: PlatisMonth[] = MONTH_PAIRS.flat();
export const ALL_HOLIDAYS: PlatisHoliday[] = [
  ...HOLIDAYS_AFTER_PAIR,
  DIA_DO_COLAPSO,
];

/**
 * Data atual da campanha. `dayOfYear` vai de 1 a 333; os feriados
 * ocupam os dias 83, 166, 249, 332 e 333.
 */
export type PlatisDate = {
  year: number;
  dayOfYear: number;
};

export const DEFAULT_PLATIS_DATE: PlatisDate = { year: 1, dayOfYear: 1 };

export type PlatisDayInfo =
  | {
      kind: "month";
      month: PlatisMonth;
      /** Dia dentro do mês, de 1 a 41. */
      day: number;
      pairIndex: number;
    }
  | {
      kind: "holiday";
      holiday: PlatisHoliday;
      /** Par depois do qual o feriado cai; null no Dia do Colapso. */
      pairIndex: number | null;
    };

export function platisDayInfo(dayOfYear: number): PlatisDayInfo {
  const day = Math.min(DAYS_PER_YEAR, Math.max(1, Math.trunc(dayOfYear)));
  if (day === DAYS_PER_YEAR) {
    return { kind: "holiday", holiday: DIA_DO_COLAPSO, pairIndex: null };
  }
  const pairIndex = Math.floor((day - 1) / DAYS_PER_PAIR_BLOCK);
  const withinBlock = ((day - 1) % DAYS_PER_PAIR_BLOCK) + 1; // 1..83
  if (withinBlock <= DAYS_PER_MONTH) {
    return {
      kind: "month",
      month: MONTH_PAIRS[pairIndex][0],
      day: withinBlock,
      pairIndex,
    };
  }
  if (withinBlock <= DAYS_PER_MONTH * 2) {
    return {
      kind: "month",
      month: MONTH_PAIRS[pairIndex][1],
      day: withinBlock - DAYS_PER_MONTH,
      pairIndex,
    };
  }
  return {
    kind: "holiday",
    holiday: HOLIDAYS_AFTER_PAIR[pairIndex],
    pairIndex,
  };
}

/** Avança (ou volta, com `days` negativo) a data da campanha. */
export function advancePlatisDate(date: PlatisDate, days = 1): PlatisDate {
  const total =
    (date.year - 1) * DAYS_PER_YEAR + (date.dayOfYear - 1) + Math.trunc(days);
  const year = Math.floor(total / DAYS_PER_YEAR) + 1;
  const dayOfYear = total - (year - 1) * DAYS_PER_YEAR + 1;
  return { year, dayOfYear };
}

/** Dia do ano (1..333) de um dia de mês, ou null se não existir. */
export function dayOfYearForMonthDay(
  monthId: string,
  day: number,
): number | null {
  if (day < 1 || day > DAYS_PER_MONTH) return null;
  for (let pairIndex = 0; pairIndex < MONTH_PAIRS.length; pairIndex++) {
    const [first, second] = MONTH_PAIRS[pairIndex];
    const blockStart = pairIndex * DAYS_PER_PAIR_BLOCK;
    if (first.id === monthId) return blockStart + day;
    if (second.id === monthId) return blockStart + DAYS_PER_MONTH + day;
  }
  return null;
}

/** Dia do ano (1..333) de um feriado, ou null se não existir. */
export function dayOfYearForHoliday(holidayId: string): number | null {
  if (holidayId === DIA_DO_COLAPSO.id) return DAYS_PER_YEAR;
  const pairIndex = HOLIDAYS_AFTER_PAIR.findIndex((h) => h.id === holidayId);
  if (pairIndex < 0) return null;
  return pairIndex * DAYS_PER_PAIR_BLOCK + DAYS_PER_PAIR_BLOCK;
}

/** "12 de DevoraZol" num dia de mês; o nome do feriado num dia de fora. */
export function formatPlatisDay(date: PlatisDate): string {
  const info = platisDayInfo(date.dayOfYear);
  return info.kind === "month"
    ? `${info.day} de ${info.month.name}`
    : info.holiday.name;
}

/** "12 de DevoraZol · Ano 1" / "Noite da Teia · Ano 1". */
export function formatPlatisDate(date: PlatisDate): string {
  return `${formatPlatisDay(date)} · Ano ${date.year}`;
}

export function isPlatisDate(value: unknown): value is PlatisDate {
  if (typeof value !== "object" || value === null) return false;
  const { year, dayOfYear } = value as Partial<PlatisDate>;
  return (
    typeof year === "number" &&
    Number.isInteger(year) &&
    year >= 1 &&
    typeof dayOfYear === "number" &&
    Number.isInteger(dayOfYear) &&
    dayOfYear >= 1 &&
    dayOfYear <= DAYS_PER_YEAR
  );
}
