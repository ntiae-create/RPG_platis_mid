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
 *
 * Áreas nomeadas do mapa — SÓ VISUAL (cenário, sem efeito mecânico):
 * - O grid 16 x 12 é dividido em 6 regiões com nome, ícone e tom
 *   próprio (ARENA_MAP_AREAS), desenhadas no piso da arena — o
 *   rótulo fica dentro do piso e inclina junto na vista 2.5D. As
 *   áreas NÃO mudam movimento, alcance, dano ou qualquer regra; se o
 *   Jota quiser efeitos de terreno depois, isso é outro trabalho (a
 *   área de cada casa sai de `areaAt`).
 * - Um único conjunto de áreas para todas as arenas: 6 áreas por
 *   arena seriam 20 x 6 = 120 definições, e a imagem de fundo da
 *   arena já muda o tema (Vulcânica, Aquática, Floresta...). Os
 *   nomes foram escolhidos para funcionar em qualquer cenário.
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
 * Uma região nomeada do mapa. Retângulo em casas (x, y = canto
 * superior esquerdo; w, h = largura e altura em casas). Só visual —
 * ver o cabeçalho do arquivo.
 */
export type ArenaMapArea = {
  id: string;
  name: string;
  emoji: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Tom sutil da área sobre o piso (fundo). */
  tint: string;
  /** Cor do rótulo da área (e do ponto na legenda). */
  labelColor: string;
};

/**
 * As 6 áreas do mapa. Cobrem o grid 16 x 12 inteiro, sem sobrepor:
 * faixa de cima (Bosque | Ruínas), faixa do meio (Lago | Círculo do
 * Duelo | Colina) e a faixa de baixo inteira (Campo). O Círculo do
 * Duelo fica no centro, onde o combate acontece.
 */
export const ARENA_MAP_AREAS: ArenaMapArea[] = [
  { id: "bosque", name: "Bosque das Brumas", emoji: "🌲", x: 0, y: 0, w: 8, h: 4, tint: "rgba(34, 197, 94, 0.10)", labelColor: "#bbf7d0" },
  { id: "ruinas", name: "Ruínas Antigas", emoji: "🏛️", x: 8, y: 0, w: 8, h: 4, tint: "rgba(148, 163, 184, 0.12)", labelColor: "#e2e8f0" },
  { id: "lago", name: "Lago Espelho", emoji: "🌊", x: 0, y: 4, w: 4, h: 4, tint: "rgba(56, 189, 248, 0.12)", labelColor: "#bae6fd" },
  { id: "circulo", name: "Círculo do Duelo", emoji: "⚔️", x: 4, y: 4, w: 8, h: 4, tint: "rgba(251, 191, 36, 0.10)", labelColor: "#fde68a" },
  { id: "colina", name: "Colina do Vento", emoji: "⛰️", x: 12, y: 4, w: 4, h: 4, tint: "rgba(45, 212, 191, 0.10)", labelColor: "#99f6e4" },
  { id: "campo", name: "Campo das Cinzas", emoji: "🌾", x: 0, y: 8, w: 16, h: 4, tint: "rgba(234, 179, 8, 0.08)", labelColor: "#fef08a" },
];

/** A área do mapa que contém a casa (x, y) — null fora do grid. */
export function areaAt(x: number, y: number): ArenaMapArea | null {
  if (x < 0 || x >= ARENA_COLS || y < 0 || y >= ARENA_ROWS) return null;
  for (const area of ARENA_MAP_AREAS) {
    if (x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h) {
      return area;
    }
  }
  return null;
}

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

/**
 * Ilusionista — Inversão Sensorial (12/12/2026): o deslocamento
 * pretendido é espelhado em relação à casa atual do alvo
 * (esquerda↔direita, frente↔trás). Quem queria ir de `from` para
 * `intended` vai para `from - (intended - from)`, preso ao grid pelo
 * mesmo clamp do movimento normal — espelho que cairia fora da arena
 * para na borda (e pode até voltar para a própria casa, se ele já
 * estiver na borda: aí o movimento espelhado é de 0 casas). Casa de
 * destino ocupada não bloqueia: o movimento normal também não bloqueia
 * ocupação (tokens podem dividir a casa), então o espelhado segue a
 * mesma regra.
 */
export function mirrorArenaPos(from: ArenaPos, intended: ArenaPos): ArenaPos {
  return clampArenaPos(
    from.x - (intended.x - from.x),
    from.y - (intended.y - from.y),
  );
}
