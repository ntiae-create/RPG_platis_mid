/**
 * Gerador de cidades coerentes do mapa de Exploração (2D, visto de cima).
 *
 * O mapa antigo (Three.js) desenhava a cidade como caixas aleatórias num
 * grid — as "ruas" eram só os vãos a cada 5 unidades, sem praça, sem
 * bairros e sem nada com nome. Aqui cada cidade tem um traçado urbano
 * próprio, determinístico (seed do id da cidade: a mesma cidade sempre
 * gera o mesmo desenho) e coerente com o tipo dela:
 *
 * - capital: muralha com portões, avenidas, praça central e bairros;
 * - cidade: ruas em grade, praça do mercado e bairros;
 * - vila: ruelas orgânicas, larguinho e poucas casas;
 * - posto avançado: paliçada com portão, pátio de armas e poucas
 *   construções.
 *
 * Uma ressalva honesta sobre os dados (`src/data/world.ts`): os 7
 * assentamentos de cada continente ficam todos num mesmo aglomerado de
 * ~12x9 células ao redor de (1000, 1500), o centro do mundo. Não dá
 * para dar a cada um uma muralha separada sem sobrepor tudo — então o
 * gerador trata o aglomerado como uma única área urbana coerente: a
 * capital é o núcleo muralhado e os demais assentamentos são bairros
 * nomeados dele, cada um com o caráter do seu tipo. Os traçados
 * individuais continuam existindo (seed por cidade) e são desenhados
 * uns sobre os outros, na ordem capital -> cidade -> vila -> posto.
 *
 * Fora das cidades o mapa mostra terreno (campo, árvores, pedras,
 * água), com a paleta do bioma do continente — a mesma lógica de
 * `getTerrainPalette` de `src/components/map/continent-grid.tsx`.
 *
 * Tudo aqui é função pura, sem React, para poder ser testado com
 * `node --test`.
 */
import { hashString, mulberry32 } from "./utils.ts";
import type { WorldCity } from "../data/world.ts";

export type CityKind = "capital" | "city" | "village" | "outpost";

export interface Point {
  x: number;
  y: number;
}

export interface StreetDef {
  id: string;
  /** Nome da via; null para vielas sem nome. */
  name: string | null;
  points: Point[];
  /** Largura em células. */
  width: number;
  major: boolean;
}

export interface BuildingDef {
  x: number;
  y: number;
  w: number;
  d: number;
  /** Índice da cor do telhado (0..3). */
  roof: 0 | 1 | 2 | 3;
  kind: "house" | "hall" | "tower" | "market" | "stable" | "barracks";
}

export interface DistrictDef {
  name: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface GateDef {
  x: number;
  y: number;
  label: string;
}

export interface CityLayout {
  cityId: string;
  name: string;
  kind: CityKind;
  cx: number;
  cy: number;
  /** Raio do traçado, em células. */
  radius: number;
  /** Muralha circular (só capital). */
  walls: { r: number; gates: GateDef[] } | null;
  /** Paliçada retangular (só posto avançado). */
  palisade: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    gate: GateDef;
  } | null;
  /** Praça ou largo central. */
  plaza: { x: number; y: number; r: number; name: string } | null;
  /** Ruas em anel (só capital): { raio, nome }. */
  rings: { r: number; name: string }[];
  streets: StreetDef[];
  districts: DistrictDef[];
  buildings: BuildingDef[];
}

/** Raio do traçado de cada tipo, em células. */
export function cityRadius(kind: CityKind): number {
  switch (kind) {
    case "capital":
      return 14;
    case "city":
      return 10;
    case "village":
      return 7;
    case "outpost":
      return 5;
  }
}

/** Rótulo do tipo, para a ficha da cidade. */
export function cityKindLabel(kind: CityKind): string {
  switch (kind) {
    case "capital":
      return "Capital";
    case "city":
      return "Cidade";
    case "village":
      return "Vila";
    case "outpost":
      return "Posto avançado";
  }
}

/** Ícone do tipo, para o marcador no mapa. */
export function cityKindIcon(kind: CityKind): string {
  switch (kind) {
    case "capital":
      return "👑";
    case "city":
      return "🏘️";
    case "village":
      return "🏡";
    case "outpost":
      return "🛡️";
  }
}

const CAPITAL_DISTRICTS = [
  "Bairro do Mercado",
  "Distrito dos Ferreiros",
  "Bairro Alto",
  "Jardins Reais",
  "Bairro do Porto",
  "Distrito dos Tecelões",
  "Bairro das Fontes",
  "Distrito dos Magos",
];

const CITY_DISTRICTS = [
  "Bairro do Comércio",
  "Bairro das Casas",
  "Distrito dos Artesãos",
  "Bairro do Rio",
  "Feira Livre",
  "Bairro dos Oleiros",
];

const VILLAGE_LANES = [
  "Caminho do Largo",
  "Trilha das Casas",
  "Caminho do Poço",
  "Trilha do Bosque",
];

function pickMany<T>(rng: () => number, pool: T[], n: number): T[] {
  const copy = [...pool];
  const out: T[] = [];
  while (copy.length > 0 && out.length < n) {
    out.push(copy.splice(Math.floor(rng() * copy.length), 1)[0] as T);
  }
  return out;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Ruas do grid global: a cada 5 células, alinhadas ao mundo (como no mapa antigo). */
export const STREET_SPACING = 5;

export function isGlobalStreetCell(x: number, y: number): boolean {
  return x % STREET_SPACING === 0 || y % STREET_SPACING === 0;
}

function buildCapital(city: WorldCity, rng: () => number): CityLayout {
  const { x: cx, y: cy } = city;
  const radius = cityRadius("capital");
  const wallR = 12;
  const gates: GateDef[] = [
    { x: cx, y: cy - wallR, label: "Portão Norte" },
    { x: cx, y: cy + wallR, label: "Portão Sul" },
    { x: cx + wallR, y: cy, label: "Portão Leste" },
    { x: cx - wallR, y: cy, label: "Portão Oeste" },
  ];
  const districtNames = pickMany(rng, CAPITAL_DISTRICTS, 4);
  const districts: DistrictDef[] = [
    { name: districtNames[0] as string, x: cx - 6, y: cy - 6, rx: 5, ry: 5 },
    { name: districtNames[1] as string, x: cx + 6, y: cy - 6, rx: 5, ry: 5 },
    { name: districtNames[2] as string, x: cx - 6, y: cy + 6, rx: 5, ry: 5 },
    { name: districtNames[3] as string, x: cx + 6, y: cy + 6, rx: 5, ry: 5 },
  ];
  const streets: StreetDef[] = [
    {
      id: `${city.id}-av-real`,
      name: "Avenida Real",
      points: [
        { x: cx, y: cy - wallR },
        { x: cx, y: cy + wallR },
      ],
      width: 1.6,
      major: true,
    },
    {
      id: `${city.id}-av-mercado`,
      name: "Avenida do Mercado",
      points: [
        { x: cx - wallR, y: cy },
        { x: cx + wallR, y: cy },
      ],
      width: 1.6,
      major: true,
    },
  ];
  const buildings: BuildingDef[] = [];
  for (let gy = cy - 11; gy <= cy + 11; gy++) {
    for (let gx = cx - 11; gx <= cx + 11; gx++) {
      if (dist(gx, gy, cx, cy) > 11) continue;
      // Não constrói em cima de rua, avenida, praça ou muralha.
      if (isGlobalStreetCell(gx, gy)) continue;
      if (Math.abs(gx - cx) < 1.2 || Math.abs(gy - cy) < 1.2) continue;
      if (dist(gx, gy, cx, cy) < 3.4) continue;
      if (Math.abs(dist(gx, gy, cx, cy) - 8) < 0.9) continue;
      if (rng() < 0.48) continue;
      const nearPlaza = dist(gx, gy, cx, cy) < 5.5;
      buildings.push({
        x: gx,
        y: gy,
        w: 0.6 + rng() * 0.7,
        d: 0.6 + rng() * 0.7,
        roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
        kind: nearPlaza
          ? rng() < 0.5
            ? "hall"
            : "market"
          : rng() < 0.06
            ? "tower"
            : "house",
      });
    }
  }
  return {
    cityId: city.id,
    name: city.name,
    kind: "capital",
    cx,
    cy,
    radius,
    walls: { r: wallR, gates },
    palisade: null,
    plaza: { x: cx, y: cy, r: 2.2, name: "Praça Central" },
    rings: [{ r: 8, name: "Rua da Muralha" }],
    streets,
    districts,
    buildings,
  };
}

function buildCity(city: WorldCity, rng: () => number): CityLayout {
  const { x: cx, y: cy } = city;
  const radius = cityRadius("city");
  const districtNames = pickMany(rng, CITY_DISTRICTS, 3);
  const districts: DistrictDef[] = [
    { name: districtNames[0] as string, x: cx - 5, y: cy - 4, rx: 4, ry: 3.5 },
    { name: districtNames[1] as string, x: cx + 5, y: cy + 4, rx: 4, ry: 3.5 },
    { name: districtNames[2] as string, x: cx + 5, y: cy - 4, rx: 4, ry: 3.5 },
  ];
  const streets: StreetDef[] = [
    {
      id: `${city.id}-av-central`,
      name: "Avenida Central",
      points: [
        { x: cx, y: cy - 9 },
        { x: cx, y: cy + 9 },
      ],
      width: 1.4,
      major: true,
    },
    {
      id: `${city.id}-rua-mercado`,
      name: "Rua do Mercado",
      points: [
        { x: cx - 9, y: cy },
        { x: cx + 9, y: cy },
      ],
      width: 1.4,
      major: true,
    },
  ];
  const buildings: BuildingDef[] = [];
  for (let gy = cy - 9; gy <= cy + 9; gy++) {
    for (let gx = cx - 9; gx <= cx + 9; gx++) {
      if (dist(gx, gy, cx, cy) > 9) continue;
      if (isGlobalStreetCell(gx, gy)) continue;
      if (Math.abs(gx - cx) < 1.1 || Math.abs(gy - cy) < 1.1) continue;
      if (dist(gx, gy, cx, cy) < 2.8) continue;
      if (rng() < 0.5) continue;
      const nearPlaza = dist(gx, gy, cx, cy) < 4.5;
      buildings.push({
        x: gx,
        y: gy,
        w: 0.6 + rng() * 0.7,
        d: 0.6 + rng() * 0.7,
        roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
        kind: nearPlaza
          ? rng() < 0.5
            ? "market"
            : "hall"
          : rng() < 0.05
            ? "tower"
            : "house",
      });
    }
  }
  return {
    cityId: city.id,
    name: city.name,
    kind: "city",
    cx,
    cy,
    radius,
    walls: null,
    palisade: null,
    plaza: { x: cx, y: cy, r: 1.8, name: "Praça do Mercado" },
    rings: [],
    streets,
    districts,
    buildings,
  };
}

function buildVillage(city: WorldCity, rng: () => number): CityLayout {
  const { x: cx, y: cy } = city;
  const radius = cityRadius("village");
  const laneNames = pickMany(rng, VILLAGE_LANES, 3);
  const streets: StreetDef[] = [];
  const buildings: BuildingDef[] = [];
  const laneAngles = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];
  laneAngles.forEach((angle, li) => {
    const points: Point[] = [{ x: cx, y: cy }];
    let px = cx;
    let py = cy;
    const steps = 3 + Math.floor(rng() * 2);
    for (let s = 0; s < steps; s++) {
      px += Math.cos(angle) * 1.8 + (rng() - 0.5) * 1.2;
      py += Math.sin(angle) * 1.8 + (rng() - 0.5) * 1.2;
      points.push({ x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10 });
    }
    streets.push({
      id: `${city.id}-lane-${li}`,
      name: laneNames[li] as string,
      points,
      width: 1,
      major: false,
    });
    // Casinhas ao longo da ruela.
    for (const p of points.slice(1)) {
      if (rng() < 0.35) continue;
      const side = rng() < 0.5 ? 1 : -1;
      const nx = -Math.sin(angle) * side * 1.3;
      const ny = Math.cos(angle) * side * 1.3;
      buildings.push({
        x: Math.round((p.x + nx) * 10) / 10,
        y: Math.round((p.y + ny) * 10) / 10,
        w: 0.7 + rng() * 0.5,
        d: 0.7 + rng() * 0.5,
        roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
        kind: "house",
      });
    }
  });
  return {
    cityId: city.id,
    name: city.name,
    kind: "village",
    cx,
    cy,
    radius,
    walls: null,
    palisade: null,
    plaza: { x: cx, y: cy, r: 1.4, name: `Largo de ${city.name}` },
    rings: [],
    streets,
    districts: [],
    buildings,
  };
}

function buildOutpost(city: WorldCity, rng: () => number): CityLayout {
  const { x: cx, y: cy } = city;
  const radius = cityRadius("outpost");
  const x0 = cx - 4;
  const y0 = cy - 3;
  const x1 = cx + 4;
  const y1 = cy + 3;
  const slots: Array<{ x: number; y: number; kind: BuildingDef["kind"] }> = [
    { x: cx - 2.5, y: cy - 1.5, kind: "barracks" },
    { x: cx + 2.5, y: cy - 1.5, kind: "barracks" },
    { x: cx - 2.5, y: cy + 1.5, kind: "stable" },
    { x: cx + 2.5, y: cy + 1.5, kind: "house" },
    { x: cx - 4, y: cy - 3, kind: "tower" },
    { x: cx + 4, y: cy + 3, kind: "tower" },
  ];
  const buildings: BuildingDef[] = [];
  for (const slot of slots) {
    if (rng() < 0.25) continue;
    buildings.push({
      x: slot.x,
      y: slot.y,
      w: slot.kind === "tower" ? 0.9 : 1.1 + rng() * 0.5,
      d: slot.kind === "tower" ? 0.9 : 0.9 + rng() * 0.5,
      roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
      kind: slot.kind,
    });
  }
  return {
    cityId: city.id,
    name: city.name,
    kind: "outpost",
    cx,
    cy,
    radius,
    walls: null,
    palisade: {
      x0,
      y0,
      x1,
      y1,
      gate: { x: cx, y: y1, label: "Portão" },
    },
    plaza: { x: cx, y: cy, r: 1.2, name: "Pátio de Armas" },
    rings: [],
    streets: [
      {
        id: `${city.id}-patio`,
        name: null,
        points: [
          { x: cx, y: y1 },
          { x: cx, y: cy },
        ],
        width: 1,
        major: false,
      },
    ],
    districts: [],
    buildings,
  };
}

/**
 * Gera o traçado de uma cidade. Determinístico: depende só do id da
 * cidade (seed), então a mesma cidade sempre gera o mesmo desenho.
 */
export function generateCityLayout(city: WorldCity): CityLayout {
  const rng = mulberry32(hashString(city.id));
  switch (city.type) {
    case "capital":
      return buildCapital(city, rng);
    case "city":
      return buildCity(city, rng);
    case "village":
      return buildVillage(city, rng);
    case "outpost":
      return buildOutpost(city, rng);
  }
}

/** Traçados do aglomerado de um continente, capital primeiro. */
export function hubLayouts(cities: WorldCity[]): CityLayout[] {
  const order: Record<CityKind, number> = {
    capital: 0,
    city: 1,
    village: 2,
    outpost: 3,
  };
  return [...cities]
    .sort((a, b) => order[a.type] - order[b.type])
    .map((c) => generateCityLayout(c));
}

/**
 * A cidade cujo traçado cobre o ponto (x, y), se houver. Quando vários
 * traçados se sobrepõem (o aglomerado é denso), vale o maior tipo
 * (capital > cidade > vila > posto).
 */
export function cityAtPoint(
  x: number,
  y: number,
  layouts: CityLayout[],
): CityLayout | null {
  let best: CityLayout | null = null;
  let bestRank = 99;
  const rank: Record<CityKind, number> = {
    capital: 0,
    city: 1,
    village: 2,
    outpost: 3,
  };
  for (const layout of layouts) {
    if (dist(x, y, layout.cx, layout.cy) <= layout.radius) {
      if (rank[layout.kind] < bestRank) {
        best = layout;
        bestRank = rank[layout.kind];
      }
    }
  }
  return best;
}

/**
 * Ruas do grid global visíveis na janela [x0..x1] x [y0..y1]: uma linha
 * vertical para cada x múltiplo de 5 e uma horizontal para cada y
 * múltiplo de 5. Igual ao mapa antigo (ruas a cada 5 células).
 */
export function globalStreets(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Array<{ x0: number; y0: number; x1: number; y1: number }> {
  const out: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const firstX = Math.ceil(x0 / STREET_SPACING) * STREET_SPACING;
  for (let x = firstX; x <= x1; x += STREET_SPACING) {
    out.push({ x0: x, y0, x1: x, y1 });
  }
  const firstY = Math.ceil(y0 / STREET_SPACING) * STREET_SPACING;
  for (let y = firstY; y <= y1; y += STREET_SPACING) {
    out.push({ x0, y0: y, x1, y1: y });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Terreno fora das cidades                                           */
/* ------------------------------------------------------------------ */

export type TerrainKind = "field" | "trees" | "rocks" | "bush" | "water";

export interface TerrainFeature {
  kind: TerrainKind;
  x: number;
  y: number;
  /** Raio em células. */
  r: number;
}

function hashCell(x: number, y: number, seed: number): number {
  const n = Math.sin((x * 127.1 + y * 311.7 + seed * 74.7) * 1.0) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Acidentes de terreno da janela [x0..x1] x [y0..y1], determinísticos
 * por célula: a mesma janela sempre gera os mesmos. `exclude` é a
 * lista de traçados de cidade — nada de árvore no meio da praça.
 * Limitado a 160 acidentes por janela.
 */
export function terrainFeatures(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  exclude: CityLayout[],
): TerrainFeature[] {
  const out: TerrainFeature[] = [];
  const step = 3;
  for (let gy = Math.floor(y0 / step) * step; gy <= y1; gy += step) {
    for (let gx = Math.floor(x0 / step) * step; gx <= x1; gx += step) {
      if (out.length >= 160) return out;
      const cx = gx + 1;
      const cy = gy + 1;
      if (
        exclude.some((l) => dist(cx, cy, l.cx, l.cy) <= l.radius + 1)
      ) {
        continue;
      }
      const h = hashCell(gx, gy, seed);
      if (h < 0.1) {
        out.push({ kind: "trees", x: cx, y: cy, r: 1.1 + hashCell(gx + 9, gy, seed) * 0.9 });
      } else if (h < 0.14) {
        out.push({ kind: "rocks", x: cx, y: cy, r: 0.5 + hashCell(gx, gy + 9, seed) * 0.5 });
      } else if (h < 0.2) {
        out.push({ kind: "bush", x: cx, y: cy, r: 0.6 + hashCell(gx + 4, gy + 4, seed) * 0.5 });
      } else if (h < 0.24) {
        out.push({ kind: "field", x: cx, y: cy, r: 1.6 + hashCell(gx + 2, gy + 7, seed) * 1.2 });
      } else if (h < 0.26) {
        out.push({ kind: "water", x: cx, y: cy, r: 1 + hashCell(gx + 7, gy + 2, seed) * 0.8 });
      }
    }
  }
  return out;
}

/**
 * Paleta do terreno por bioma/afinidade — mesma lógica de
 * `getTerrainPalette` de `src/components/map/continent-grid.tsx`,
 * para os dois mapas 2D terem a mesma cara.
 */
export interface TerrainPalette {
  base: string;
  light: string;
  dark: string;
  accent: string;
}

export function getExplorationPalette(
  biome: string,
  affinity?: string,
): TerrainPalette {
  const text = `${biome} ${affinity ?? ""}`.toLowerCase();
  if (text.includes("vulc") || text.includes("fogo")) {
    return { base: "#241714", light: "#493020", dark: "#15100f", accent: "#8b4930" };
  }
  if (text.includes("deserto") || text.includes("sol") || text.includes("areia")) {
    return { base: "#292319", light: "#51452d", dark: "#17140f", accent: "#9a7940" };
  }
  if (text.includes("floresta") || text.includes("bosque") || text.includes("campos")) {
    return { base: "#172019", light: "#2d3b2d", dark: "#0d130f", accent: "#536c4d" };
  }
  if (
    text.includes("gelo") ||
    text.includes("tundra") ||
    text.includes("névoa") ||
    text.includes("montanha")
  ) {
    return { base: "#1b2223", light: "#344347", dark: "#0d1213", accent: "#657d82" };
  }
  if (text.includes("mar") || text.includes("arquipélago") || text.includes("água")) {
    return { base: "#142126", light: "#28414a", dark: "#0a1216", accent: "#477985" };
  }
  if (text.includes("caverna") || text.includes("subterr") || text.includes("obsidiana")) {
    return { base: "#19171e", light: "#312d3b", dark: "#0b0a0f", accent: "#62566e" };
  }
  if (text.includes("noite") || text.includes("trevas")) {
    return { base: "#151520", light: "#29283b", dark: "#09090f", accent: "#5b547c" };
  }
  if (text.includes("vento")) {
    return { base: "#18211e", light: "#304139", dark: "#0b110f", accent: "#607d70" };
  }
  return { base: "#1d211b", light: "#34392f", dark: "#0d100c", accent: "#66705a" };
}

/** Cores de telhado, iguais às do mapa antigo. */
export const ROOF_COLORS = ["#625448", "#494944", "#76634c", "#3d4140"];
