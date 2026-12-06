/**
 * Arena de combate 16 x 12 — regras de movimento e área de acerto.
 *
 * Movimento (regra nova, documentada aqui porque não existia nenhuma
 * no repo — a busca por "movimento"/"deslocamento" só encontra flavor
 * de boss em world.ts):
 * - Cada participante tem 5 casas de movimento por turno.
 * - O limite zera quando o turno do participante começa (Próximo
 *   Turno) e no início do combate. Não acumula de um turno para o outro.
 * - Distância medida em casas (Manhattan), igual ao "aliado próximo"
 *   que já existe no jogo (isAllyNearby, Manhattan <= 4).
 *
 * Quem move o quê — vínculo por NOME (igual aos kits e às árvores):
 * - Cada jogador controla o próprio personagem de acordo com o nome,
 *   com a mesma normalização dos kits (`normalizeCharName`: ignora
 *   maiúscula, acento e espaços nas pontas — "Ayles", "ayles" e "Áyles"
 *   são o mesmo personagem). O jogador declara quem ele é no seletor
 *   "Sou o..." da arena e o vínculo fica salvo na sessão
 *   (store.arenaIdentityName, persistido); sem declaração, usa-se o
 *   nome do personagem do próprio jogador (selfId).
 * - O mestre move qualquer participante (jogador, NPC, inimigo).
 * - A checagem vive no store (moveCombatParticipant) e o movimento do
 *   jogador chega ao mestre por P2P ("combat-move", ver mesa.tsx) —
 *   sem isso o movimento local do jogador seria sobrescrito pelo
 *   snapshot de combate do mestre. A mensagem carrega o nome declarado
 *   (`playerName`) e o mestre só aceita se o nome resolver para o
 *   personagem movido (isAuthorizedCombatMove) — no cliente do mestre
 *   o papel sozinho liberaria qualquer um, então a autoridade é o nome.
 *
 * Área de acerto (só visualização — não bloqueia a rolagem, o mestre
 * arbitra):
 * - Ataque básico: alcance 1 (corpo a corpo). Armas não têm alcance
 *   no repo, então não há outro valor para usar.
 * - Skills usam o próprio `range` delas — o alcance varia por skill
 *   (ex.: no kit do Hilak, Quebra das Chamas e Cura infernal têm
 *   range 12 e Chamas Críticas, ataque-mágico, range 6).
 * - Skill sem `range` salvo usa um padrão por tipo
 *   (DEFAULT_SKILL_RANGE_BY_TYPE): ataque-mágico e debuff miram longe
 *   (6), buff e cura miram aliado próximo (3), ataque é corpo a corpo
 *   (1). Os padrões só valem quando não há range salvo — nunca
 *   contradizem os ranges dos kits.
 * - Alvo único: só a casa do alvo.
 * - Área (`target: "area"`): casas a até `areaSquares` (padrão 1) da
 *   casa do alvo. Skills de kit não têm `areaSquares`, então usam 1.
 *
 * Vista 2.5D e voo:
 * - A arena é renderizada inclinada em perspectiva (rotateX de
 *   ARENA_TILT_DEG, CSS 3D puro, sem motor 3D). O clique para mover
 *   continua funcionando porque cada casa é um elemento próprio — o
 *   navegador faz o hit-test sob o transform (o cálculo linear por
 *   getBoundingClientRect quebraria com a inclinação).
 * - Quem está voando (`combatAirborne[id] === true`) flutua acima da
 *   casa (translateZ de FLY_ELEVATION_PX) com sombra no chão, marca
 *   de asa e selo "AR". Na vista de cima a elevação não aparece, mas
 *   a marca de asa continua.
 * - Voo é um conceito geral da arena: o mapa `combatAirborne` marca
 *   qualquer participante como voador (para os próximos seres
 *   voadores). O primeiro é o Hræsvelgr: o `airborne` do meta dele
 *   (`HraesvelgrMeta`, "no ar = imune a corpo a corpo") é espelhado
 *   em `combatAirborne["world-boss"]` — voando no início da luta e
 *   na Queda do Céu ele desce (airborne: false) e volta no turno
 *   seguinte.
 * - Corpo a corpo não acerta quem está no ar (é a regra do
 *   Hræsvelgr, `hraesvelgrBlocksMelee`, generalizada): ataque básico
 *   e skills de alcance 1 não alcançam o voador; skills à distância
 *   (alcance 2+) alcançam normalmente. Só o desenho da área mostra
 *   isso — a rolagem não é bloqueada, o mestre arbitra.
 */

import type { SkillType } from "../data/types.ts";
// Import relativo com extensão .ts (não "@/...") para o `node --test`
// do repo resolver sem alias — é a mesma função dos kits, sem duplicar.
import { normalizeCharName } from "../data/character-kits/types.ts";

export const ARENA_COLS = 16;
export const ARENA_ROWS = 12;

/** Casas de movimento por turno para cada participante. */
export const MOVE_PER_TURN = 5;

/** Alcance do ataque básico (corpo a corpo). */
export const BASIC_ATTACK_RANGE = 1;

/** Ângulo da inclinação da arena na vista 2.5D (rotateX, em graus). */
export const ARENA_TILT_DEG = 50;

/** Altura (translateZ, em px) do token de quem está voando, na vista 2.5D. */
export const FLY_ELEVATION_PX = 26;

/** Vista da arena: inclinada em perspectiva (2.5D) ou de cima. */
export type ArenaView = "2.5d" | "topo";

/**
 * Id do World Boss como participante da arena. O boss não é personagem
 * nem inimigo comum, então usa um id próprio (posição e voo dele vivem
 * em combatPositions/combatAirborne como os dos outros participantes).
 */
export const BOSS_PARTICIPANT_ID = "world-boss";

export type ArenaPos = { x: number; y: number };

export type ArenaRole = "mestre" | "jogador";

export function manhattan(a: ArenaPos, b: ArenaPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function clampArenaPos(x: number, y: number): ArenaPos {
  return {
    x: Math.max(0, Math.min(ARENA_COLS - 1, Math.round(x))),
    y: Math.max(0, Math.min(ARENA_ROWS - 1, Math.round(y))),
  };
}

export function cellKey(pos: ArenaPos): string {
  return `${pos.x},${pos.y}`;
}

/**
 * Casas a até `range` de distância (Manhattan) da origem, sem a origem.
 * São as casas que uma habilidade de alcance `range` pode mirar.
 */
export function cellsWithin(origin: ArenaPos, range: number): ArenaPos[] {
  const cells: ArenaPos[] = [];
  if (range <= 0) return cells;
  for (let y = 0; y < ARENA_ROWS; y += 1) {
    for (let x = 0; x < ARENA_COLS; x += 1) {
      const dist = Math.abs(x - origin.x) + Math.abs(y - origin.y);
      if (dist > 0 && dist <= range) cells.push({ x, y });
    }
  }
  return cells;
}

/**
 * Casas da área de efeito ao redor do centro (a casa do alvo),
 * incluindo o centro. Raio em casas (Manhattan).
 */
export function areaCells(center: ArenaPos, radius: number): ArenaPos[] {
  const cells: ArenaPos[] = [];
  const r = Math.max(0, radius);
  for (let y = 0; y < ARENA_ROWS; y += 1) {
    for (let x = 0; x < ARENA_COLS; x += 1) {
      if (Math.abs(x - center.x) + Math.abs(y - center.y) <= r) {
        cells.push({ x, y });
      }
    }
  }
  return cells;
}

export type SkillRangeInfo = {
  /** Alcance máximo (Manhattan) a partir do atacante. */
  range: number;
  target: "unico" | "area";
  /** Raio da área ao redor da casa do alvo (0 = só a casa do alvo). */
  radius: number;
};

/**
 * Alcance padrão quando a skill não tem `range` salvo. Ataque-mágico e
 * debuff miram longe; buff e cura miram aliado próximo; ataque é corpo
 * a corpo, igual ao ataque básico. Só vale sem range salvo — os kits
 * sempre trazem o próprio range (ex.: Hilak, debuff 12 / heal 12 /
 * ataque-mágico 6 e 12).
 */
export const DEFAULT_SKILL_RANGE_BY_TYPE: Record<SkillType, number> = {
  ataque: 1,
  "ataque-magico": 6,
  debuff: 6,
  heal: 3,
  buff: 3,
};

/**
 * Extrai alcance/área de uma skill (regular ou de kit). Com `range`
 * salvo, usa ele; sem ele, usa o padrão do tipo da skill (sem tipo,
 * 1). Área sem `areaSquares` usa raio 1.
 */
export function skillRangeInfo(skill: {
  range?: number;
  type?: SkillType | string;
  target?: string;
  areaSquares?: number;
}): SkillRangeInfo {
  const hasRange = typeof skill.range === "number" && skill.range > 0;
  const range = hasRange
    ? skill.range!
    : (DEFAULT_SKILL_RANGE_BY_TYPE[skill.type as SkillType] ?? BASIC_ATTACK_RANGE);
  const target = skill.target === "area" ? ("area" as const) : ("unico" as const);
  const radius = target === "area" ? Math.max(1, skill.areaSquares ?? 1) : 0;
  return { range, target, radius };
}

/**
 * Resolve um nome de personagem para o id dele, com a mesma
 * normalização dos kits/árvores (normalizeCharName: sem maiúscula,
 * sem acento, sem espaços nas pontas). Nome que não casa com ninguém
 * resolve para null — não move ninguém.
 */
export function resolveCharacterIdByName(
  characters: Record<string, { name: string }>,
  name: string,
): string | null {
  const wanted = normalizeCharName(name);
  if (!wanted) return null;
  for (const [id, ch] of Object.entries(characters)) {
    if (normalizeCharName(ch.name) === wanted) return id;
  }
  return null;
}

/**
 * O id do personagem que o jogador controla na arena, pelo vínculo por
 * nome. Sem nome declarado, usa o nome do personagem do próprio
 * jogador (selfId) — é o padrão do seletor "Sou o...". O mestre não
 * precisa de vínculo (move todo mundo) e retorna null.
 */
export function resolveArenaSelfId(
  role: ArenaRole | null,
  declaredName: string | null,
  characters: Record<string, { name: string }>,
  selfId: string | null,
): string | null {
  if (role !== "jogador") return null;
  const name =
    declaredName ?? (selfId ? characters[selfId]?.name ?? null : null);
  if (!name) return null;
  return resolveCharacterIdByName(characters, name);
}

/**
 * Autoridade do mestre sobre um "combat-move" vindo de um jogador: só
 * aceita se o nome declarado por quem enviou resolver para o personagem
 * que está sendo movido. Sem nome, ou com nome de outro personagem, o
 * movimento é recusado (o snapshot do mestre devolve a posição certa).
 */
export function isAuthorizedCombatMove(
  characters: Record<string, { name: string }>,
  playerName: string | null | undefined,
  characterId: string,
): boolean {
  if (!playerName) return false;
  const senderId = resolveCharacterIdByName(characters, playerName);
  return senderId !== null && senderId === characterId;
}

/** Quem pode mover este participante na arena. */
export function canMoveParticipant(
  role: ArenaRole | null,
  ownId: string | null,
  participantId: string,
): boolean {
  if (role === "mestre") return true;
  // Sem papel definido não se move nada (a mesa exige escolher o papel).
  if (role !== "jogador") return false;
  return ownId !== null && ownId === participantId;
}

/** Este participante está voando (no ar) na arena. */
export function isAirborne(
  airborne: Record<string, boolean>,
  id: string,
): boolean {
  return airborne[id] === true;
}

/**
 * Corpo a corpo não acerta quem está no ar. É a regra do Hræsvelgr
 * (`hraesvelgrBlocksMelee`: imune a melee enquanto airborne),
 * generalizada para qualquer participante voador.
 */
export function meleeBlockedByAir(airborne: boolean): boolean {
  return airborne;
}

/**
 * Dá para acertar o alvo com um ataque/skill de alcance `range`, a
 * `dist` casas de distância, levando o voo em conta: no ar, só
 * alcance 2+ alcança (o básico e skills de alcance 1 não); no chão,
 * vale só a distância. Não bloqueia a rolagem — só o desenho da área.
 */
export function canHitTarget(
  range: number,
  dist: number,
  airborne: boolean,
): boolean {
  if (airborne && range <= 1) return false;
  return dist <= range;
}

/** Custo em casas para ir de `from` até `to` (Manhattan). */
export function movementCost(from: ArenaPos, to: ArenaPos): number {
  return manhattan(from, to);
}
