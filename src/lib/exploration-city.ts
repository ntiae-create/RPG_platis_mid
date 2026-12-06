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
 * Ruas (redesenho v2 — as ruas do v1 pareciam só linhas largas formando
 * quadrados): a rede viária dentro da cidade é orgânica e tem hierarquia
 * — avenidas (largas, com calçada e linha central), ruas (médias, com
 * calçada fina) e vielas/becos (estreitos, sem linha central). As vias
 * são polilinhas curvas (nada de grade perfeita): cruzamentos em T, ruas
 * que terminam na praça ou na muralha, anel ondulado ao redor do centro.
 * Os prédios são colocados ao longo das ruas, voltados para elas (a porta
 * aponta para a via), e há árvores ao longo das avenidas. O traçado de
 * ruas a cada 5 células (`STREET_SPACING`) só aparece fora das cidades,
 * bem suave, como fundo — dentro da cidade ele é coberto pelo chão da
 * cidade.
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

/** Hierarquia viária: avenida > rua > viela/beco. */
export type StreetKind = "avenue" | "street" | "alley";

export interface StreetDef {
  id: string;
  /** Nome da via; null para vielas sem nome. */
  name: string | null;
  kind: StreetKind;
  points: Point[];
  /** Largura em células. */
  width: number;
  major: boolean;
  /** Polilinha fechada (anel). */
  closed?: boolean;
}

export interface BuildingDef {
  x: number;
  y: number;
  w: number;
  d: number;
  /** Índice da cor do telhado (0..3). */
  roof: 0 | 1 | 2 | 3;
  kind: "house" | "hall" | "tower" | "market" | "stable" | "barracks";
  /**
   * Rotação em graus. O eixo comprido do prédio fica paralelo à rua e a
   * porta fica no lado local +y — ou seja, a porta aponta para a via.
   */
  angle: number;
}

export interface TreeDef {
  x: number;
  y: number;
  r: number;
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
  /** Árvores ao longo das avenidas. */
  trees: TreeDef[];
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

/** Ruas secundárias da capital (nomes únicos por cidade). */
const CAPITAL_SECONDARY_STREETS = [
  "Rua dos Ferreiros",
  "Rua do Porto",
  "Travessa das Fontes",
  "Rua dos Tecelões",
  "Rua Alta",
  "Travessa do Mercado",
  "Rua das Flores",
  "Beco do Mago",
];

/** Ruas secundárias da cidade (nomes únicos por cidade). */
const CITY_SECONDARY_STREETS = [
  "Rua das Flores",
  "Travessa do Ferreiro",
  "Rua do Rio",
  "Beco da Feira",
  "Rua dos Oleiros",
  "Travessa das Casas",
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

/* ------------------------------------------------------------------ */
/* Geometria das ruas                                                  */
/* ------------------------------------------------------------------ */

/**
 * Polilinha curva entre dois pontos: [from, meio1, meio2, to]. Os meios
 * desviam perpendicularmente (no mínimo 45% de `bend`, até 100%) — é o
 * que tira a rua do traçado reto e faz ela parecer uma via, não uma
 * régua. O desvio mínimo garante que a curva sempre aparece.
 */
function curvedPath(
  rng: () => number,
  from: Point,
  to: Point,
  bend: number,
): Point[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const off = () =>
    (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.55) * bend;
  const o1 = off();
  const o2 = off();
  const round = (p: Point): Point => ({
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
  });
  return [
    round(from),
    round({ x: from.x + dx * 0.33 + nx * o1, y: from.y + dy * 0.33 + ny * o1 }),
    round({ x: from.x + dx * 0.66 + nx * o2, y: from.y + dy * 0.66 + ny * o2 }),
    round(to),
  ];
}

/**
 * Trava um ponto no anel [rMin..rMax] ao redor do centro (escala radial).
 * Garante que a rua termina na praça ou na muralha/borda, nunca no meio
 * do nada nem atravessando a praça.
 */
function clampRadial(
  p: Point,
  cx: number,
  cy: number,
  rMin: number,
  rMax: number,
): Point {
  const d = dist(p.x, p.y, cx, cy);
  if (d < 0.01) return { x: cx + rMin, y: cy };
  if (d < rMin || d > rMax) {
    const r = Math.max(rMin, Math.min(rMax, d));
    return {
      x: Math.round((cx + ((p.x - cx) / d) * r) * 10) / 10,
      y: Math.round((cy + ((p.y - cy) / d) * r) * 10) / 10,
    };
  }
  return p;
}

/**
 * Ponta de uma rua secundária: sai do `start` em diagonal (meio radial,
 * meio tangente — nunca em cima da avenida de onde saiu) até a praça
 * (`outward=false`) ou até a muralha/borda (`outward=true`).
 */
function diagonalEnd(
  rng: () => number,
  start: Point,
  cx: number,
  cy: number,
  outward: boolean,
  rMin: number,
  rMax: number,
): Point {
  const dx = start.x - cx;
  const dy = start.y - cy;
  const d = Math.hypot(dx, dy) || 1;
  const rx = dx / d;
  const ry = dy / d;
  const tx = -ry;
  const ty = rx;
  const s = outward ? 0.7 : -0.7;
  const t = (rng() < 0.5 ? -1 : 1) * 0.7;
  const norm = Math.hypot(s, t);
  const ux = (rx * s + tx * t) / norm;
  const uy = (ry * s + ty * t) / norm;
  const radialRate = Math.abs(ux * rx + uy * ry);
  const target = outward ? rMax : rMin;
  const len = Math.max(1.5, Math.abs(target - d) / Math.max(0.3, radialRate));
  const rawEnd = { x: start.x + ux * len, y: start.y + uy * len };
  return clampRadial(rawEnd, cx, cy, rMin, rMax);
}

/** Pontos de um anel ondulado (raio com jitter) ao redor do centro. */
function ringPoints(
  cx: number,
  cy: number,
  r: number,
  rng: () => number,
  n = 12,
): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r + (rng() - 0.5) * 1.2;
    pts.push({
      x: Math.round((cx + rr * Math.cos(a)) * 10) / 10,
      y: Math.round((cy + rr * Math.sin(a)) * 10) / 10,
    });
  }
  return pts;
}

/** Distância de um ponto a um segmento + parâmetro t (0..1) no segmento. */
function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { d: number; t: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + dx * t;
  const qy = ay + dy * t;
  return { d: Math.hypot(px - qx, py - qy), t };
}

/** Menor distância de um ponto a uma polilinha (e o ângulo do segmento). */
export function nearestOnStreets(
  x: number,
  y: number,
  streets: StreetDef[],
): { street: StreetDef; d: number; angleDeg: number; px: number; py: number } | null {
  let best: {
    street: StreetDef;
    d: number;
    angleDeg: number;
    px: number;
    py: number;
  } | null = null;
  for (const st of streets) {
    const pts = st.points;
    const count = st.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = pts[i] as Point;
      const b = pts[(i + 1) % pts.length] as Point;
      const q = distToSegment(x, y, a.x, a.y, b.x, b.y);
      if (!best || q.d < best.d) {
        const angleDeg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const px = a.x + (b.x - a.x) * q.t;
        const py = a.y + (b.y - a.y) * q.t;
        best = { street: st, d: q.d, angleDeg, px, py };
      }
    }
  }
  return best;
}

/**
 * Coloca prédios ao longo das ruas, dos dois lados, voltados para a via.
 * A porta de cada prédio aponta para a rua (ângulo = direção da rua,
 * +180° quando o prédio está do outro lado). Nada é colocado em cima de
 * praça, muralha, portão ou outra rua.
 */
function placeBuildingsAlongStreets(
  rng: () => number,
  opts: {
    cx: number;
    cy: number;
    radius: number;
    plaza: { x: number; y: number; r: number } | null;
    wallR: number | null;
    gates: GateDef[];
    streets: StreetDef[];
    kindFor: (
      x: number,
      y: number,
      nearPlaza: boolean,
      rng: () => number,
    ) => BuildingDef["kind"];
    skipChance?: number;
  },
): BuildingDef[] {
  const out: BuildingDef[] = [];
  const placed: Point[] = [];
  for (const st of opts.streets) {
    const pts = st.points;
    const segCount = st.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i] as Point;
      const b = pts[(i + 1) % pts.length] as Point;
      const segLen = dist(a.x, a.y, b.x, b.y);
      if (segLen < 0.5) continue;
      const theta = Math.atan2(b.y - a.y, b.x - a.x);
      const nx = -Math.sin(theta);
      const ny = Math.cos(theta);
      const step = 1.7 + rng() * 0.4;
      for (let d = 0.9; d < segLen - 0.9; d += step) {
        const px = a.x + Math.cos(theta) * d;
        const py = a.y + Math.sin(theta) * d;
        for (const side of [1, -1] as const) {
          if (rng() < (opts.skipChance ?? 0.22)) continue;
          const off = st.width / 2 + 0.75 + rng() * 0.35;
          const bx = px + nx * off * side;
          const by = py + ny * off * side;
          if (dist(bx, by, opts.cx, opts.cy) > opts.radius - 0.4) continue;
          if (
            opts.plaza &&
            dist(bx, by, opts.plaza.x, opts.plaza.y) < opts.plaza.r + 0.9
          )
            continue;
          if (opts.wallR !== null) {
            if (dist(bx, by, opts.cx, opts.cy) > opts.wallR - 1.0) continue;
          }
          if (opts.gates.some((g) => dist(bx, by, g.x, g.y) < 1.8)) continue;
          if (placed.some((p) => dist(bx, by, p.x, p.y) < 1.25)) continue;
          // Não pode cair em cima de outra rua.
          let onOther = false;
          for (const s2 of opts.streets) {
            if (s2.id === st.id) continue;
            const c2 = s2.closed ? s2.points.length : s2.points.length - 1;
            for (let j = 0; j < c2; j++) {
              const p = s2.points[j] as Point;
              const q = s2.points[(j + 1) % s2.points.length] as Point;
              if (
                distToSegment(bx, by, p.x, p.y, q.x, q.y).d <
                s2.width / 2 + 0.55
              ) {
                onOther = true;
                break;
              }
            }
            if (onOther) break;
          }
          if (onOther) continue;
          const nearPlaza = opts.plaza
            ? dist(bx, by, opts.plaza.x, opts.plaza.y) < 5.5
            : false;
          // Porta no lado local +y: ângulo = direção da rua (+180° do outro lado).
          const angleDeg =
            (theta * 180) / Math.PI + (side === 1 ? 180 : 0);
          out.push({
            x: Math.round(bx * 10) / 10,
            y: Math.round(by * 10) / 10,
            w: 0.7 + rng() * 0.5,
            d: 0.6 + rng() * 0.5,
            roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
            kind: opts.kindFor(bx, by, nearPlaza, rng),
            angle: Math.round(angleDeg * 10) / 10,
          });
          placed.push({ x: bx, y: by });
        }
      }
    }
  }
  return out;
}

/** Árvores ao longo das avenidas, alternando os lados. */
function treesAlongAvenues(
  rng: () => number,
  streets: StreetDef[],
  plaza: { x: number; y: number; r: number } | null,
): TreeDef[] {
  const out: TreeDef[] = [];
  for (const st of streets) {
    if (st.kind !== "avenue") continue;
    const pts = st.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i] as Point;
      const b = pts[i + 1] as Point;
      const segLen = dist(a.x, a.y, b.x, b.y);
      if (segLen < 1) continue;
      const theta = Math.atan2(b.y - a.y, b.x - a.x);
      const nx = -Math.sin(theta);
      const ny = Math.cos(theta);
      let side = rng() < 0.5 ? 1 : -1;
      for (let d = 1.4; d < segLen - 1; d += 2.6) {
        side = -side as 1 | -1;
        const off = st.width / 2 + 0.55 + rng() * 0.3;
        const tx = a.x + Math.cos(theta) * d + nx * off * side;
        const ty = a.y + Math.sin(theta) * d + ny * off * side;
        if (plaza && dist(tx, ty, plaza.x, plaza.y) < plaza.r + 0.8) continue;
        out.push({
          x: Math.round(tx * 10) / 10,
          y: Math.round(ty * 10) / 10,
          r: 0.28 + rng() * 0.12,
        });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Construtores por tipo                                              */
/* ------------------------------------------------------------------ */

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
  const plaza = { x: cx, y: cy, r: 2.2, name: "Praça Central" };
  const districtNames = pickMany(rng, CAPITAL_DISTRICTS, 4);
  const districts: DistrictDef[] = [
    { name: districtNames[0] as string, x: cx - 6, y: cy - 6, rx: 5, ry: 5 },
    { name: districtNames[1] as string, x: cx + 6, y: cy - 6, rx: 5, ry: 5 },
    { name: districtNames[2] as string, x: cx - 6, y: cy + 6, rx: 5, ry: 5 },
    { name: districtNames[3] as string, x: cx + 6, y: cy + 6, rx: 5, ry: 5 },
  ];
  // Avenidas curvas de portão a portão, passando pela praça.
  const streets: StreetDef[] = [
    {
      id: `${city.id}-av-real`,
      name: "Avenida Real",
      kind: "avenue",
      points: curvedPath(
        rng,
        { x: cx, y: cy - wallR },
        { x: cx, y: cy + wallR },
        1.2,
      ),
      width: 1.6,
      major: true,
    },
    {
      id: `${city.id}-av-mercado`,
      name: "Avenida do Mercado",
      kind: "avenue",
      points: curvedPath(
        rng,
        { x: cx - wallR, y: cy },
        { x: cx + wallR, y: cy },
        1.2,
      ),
      width: 1.6,
      major: true,
    },
    {
      id: `${city.id}-anel`,
      name: "Rua da Muralha",
      kind: "street",
      points: ringPoints(cx, cy, 8, rng),
      width: 1.0,
      major: false,
      closed: true,
    },
  ];
  // Ruas secundárias orgânicas: do anel para a praça ou da avenida
  // para a muralha — cruzamentos em T, nunca grade paralela.
  const secNames = pickMany(rng, CAPITAL_SECONDARY_STREETS, 6);
  for (let i = 0; i < 6; i++) {
    const fromRing = rng() < 0.5;
    const angle = rng() * Math.PI * 2;
    let start: Point;
    if (fromRing) {
      start = { x: cx + 8 * Math.cos(angle), y: cy + 8 * Math.sin(angle) };
    } else {
      // Começa na avenida, longe da praça (cruzamento em T).
      const along = (rng() < 0.5 ? -1 : 1) * (3 + rng() * 4);
      start =
        rng() < 0.5
          ? { x: cx + along, y: cy }
          : { x: cx, y: cy + along };
    }
    const dStart = dist(start.x, start.y, cx, cy);
    // Do anel vai para a praça; da avenida vai para a muralha.
    // Em diagonal: nunca em cima da avenida de onde saiu.
    const outward = !fromRing;
    const end = diagonalEnd(
      rng,
      start,
      cx,
      cy,
      dStart < plaza.r + 1.2 ? true : outward,
      plaza.r + 1.0,
      wallR - 0.8,
    );
    const isAlley = i >= 4;
    streets.push({
      id: `${city.id}-sec-${i}`,
      name: secNames[i] as string,
      kind: isAlley ? "alley" : "street",
      points: curvedPath(rng, start, end, 0.7),
      width: isAlley ? 0.6 : 1.0,
      major: false,
    });
  }
  const buildings = placeBuildingsAlongStreets(rng, {
    cx,
    cy,
    radius,
    plaza,
    wallR,
    gates,
    streets,
    kindFor: (_x, _y, nearPlaza, r) =>
      nearPlaza
        ? r() < 0.5
          ? "hall"
          : "market"
        : r() < 0.06
          ? "tower"
          : "house",
  });
  const trees = treesAlongAvenues(rng, streets, plaza);
  return {
    cityId: city.id,
    name: city.name,
    kind: "capital",
    cx,
    cy,
    radius,
    walls: { r: wallR, gates },
    palisade: null,
    plaza,
    rings: [{ r: 8, name: "Rua da Muralha" }],
    streets,
    districts,
    buildings,
    trees,
  };
}

function buildCity(city: WorldCity, rng: () => number): CityLayout {
  const { x: cx, y: cy } = city;
  const radius = cityRadius("city");
  const plaza = { x: cx, y: cy, r: 1.8, name: "Praça do Mercado" };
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
      kind: "avenue",
      points: curvedPath(
        rng,
        { x: cx, y: cy - 9 },
        { x: cx, y: cy + 9 },
        1.0,
      ),
      width: 1.4,
      major: true,
    },
    {
      id: `${city.id}-rua-mercado`,
      name: "Rua do Mercado",
      kind: "avenue",
      points: curvedPath(
        rng,
        { x: cx - 9, y: cy },
        { x: cx + 9, y: cy },
        1.0,
      ),
      width: 1.4,
      major: true,
    },
  ];
  // Ruas secundárias orgânicas em T a partir das avenidas.
  const secNames = pickMany(rng, CITY_SECONDARY_STREETS, 5);
  for (let i = 0; i < 5; i++) {
    const along = (rng() < 0.5 ? -1 : 1) * (2.5 + rng() * 4.5);
    const vertical = rng() < 0.5;
    const start: Point = vertical
      ? { x: cx + along, y: cy }
      : { x: cx, y: cy + along };
    // Sai da avenida em diagonal e termina na praça ou na borda.
    const dStart = dist(start.x, start.y, cx, cy);
    const outward = dStart < plaza.r + 1.2 ? true : rng() < 0.5;
    const end = diagonalEnd(
      rng,
      start,
      cx,
      cy,
      outward,
      plaza.r + 1.0,
      radius - 0.5,
    );
    const isAlley = i >= 3;
    streets.push({
      id: `${city.id}-sec-${i}`,
      name: secNames[i] as string,
      kind: isAlley ? "alley" : "street",
      points: curvedPath(rng, start, end, 0.6),
      width: isAlley ? 0.6 : 1.0,
      major: false,
    });
  }
  const buildings = placeBuildingsAlongStreets(rng, {
    cx,
    cy,
    radius,
    plaza,
    wallR: null,
    gates: [],
    streets,
    kindFor: (_x, _y, nearPlaza, r) =>
      nearPlaza
        ? r() < 0.5
          ? "market"
          : "hall"
        : r() < 0.05
          ? "tower"
          : "house",
  });
  const trees = treesAlongAvenues(rng, streets, plaza);
  return {
    cityId: city.id,
    name: city.name,
    kind: "city",
    cx,
    cy,
    radius,
    walls: null,
    palisade: null,
    plaza,
    rings: [],
    streets,
    districts,
    buildings,
    trees,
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
      kind: "alley",
      points,
      width: 0.7,
      major: false,
    });
    // Casinhas ao longo da ruela, voltadas para ela.
    for (const p of points.slice(1)) {
      if (rng() < 0.35) continue;
      const side = rng() < 0.5 ? 1 : -1;
      const nx = -Math.sin(angle) * side * 1.3;
      const ny = Math.cos(angle) * side * 1.3;
      const angleDeg = (angle * 180) / Math.PI + (side === 1 ? 180 : 0);
      buildings.push({
        x: Math.round((p.x + nx) * 10) / 10,
        y: Math.round((p.y + ny) * 10) / 10,
        w: 0.7 + rng() * 0.5,
        d: 0.7 + rng() * 0.5,
        roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
        kind: "house",
        angle: Math.round(angleDeg * 10) / 10,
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
    trees: [],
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
    // Porta voltada para o pátio central.
    const dx = cx - slot.x;
    const dy = cy - slot.y;
    const angleDeg = (Math.atan2(-dx, dy) * 180) / Math.PI;
    buildings.push({
      x: slot.x,
      y: slot.y,
      w: slot.kind === "tower" ? 0.9 : 1.1 + rng() * 0.5,
      d: slot.kind === "tower" ? 0.9 : 0.9 + rng() * 0.5,
      roof: Math.floor(rng() * 4) as 0 | 1 | 2 | 3,
      kind: slot.kind,
      angle: Math.round(angleDeg * 10) / 10,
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
        kind: "alley",
        points: [
          { x: cx, y: y1 },
          { x: cx, y: cy },
        ],
        width: 0.7,
        major: false,
      },
    ],
    districts: [],
    buildings,
    trees: [],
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
 * múltiplo de 5. Igual ao mapa antigo (ruas a cada 5 células). Dentro
 * das cidades elas somem sob o chão da cidade — no mapa, desenhe o grid
 * suave (fino, opaco) e o chão da cidade por cima.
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
