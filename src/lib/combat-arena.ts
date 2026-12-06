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
 * Quem move o quê:
 * - O mestre move qualquer participante (jogador, NPC, inimigo).
 * - O jogador move SÓ o próprio personagem (store.selfId).
 * - A checagem vive no store (moveCombatParticipant) e o movimento do
 *   jogador chega ao mestre por P2P ("combat-move", ver mesa.tsx) —
 *   sem isso o movimento local do jogador seria sobrescrito pelo
 *   snapshot de combate do mestre.
 *
 * Área de acerto (só visualização — não bloqueia a rolagem, o mestre
 * arbitra):
 * - Alcance (`range`, padrão 1): casas a até `range` do atacante.
 * - Alvo único: só a casa do alvo.
 * - Área (`target: "area"`): casas a até `areaSquares` (padrão 1) da
 *   casa do alvo. Skills de kit não têm `areaSquares`, então usam 1.
 * - Ataque básico: alcance 1 (corpo a corpo). Armas não têm alcance
 *   no repo, então não há outro valor para usar.
 */

export const ARENA_COLS = 16;
export const ARENA_ROWS = 12;

/** Casas de movimento por turno para cada participante. */
export const MOVE_PER_TURN = 5;

/** Alcance do ataque básico (corpo a corpo). */
export const BASIC_ATTACK_RANGE = 1;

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
 * Extrai alcance/área de uma skill (regular ou de kit). Sem `range`,
 * usa o padrão 1. Área sem `areaSquares` usa raio 1.
 */
export function skillRangeInfo(skill: {
  range?: number;
  target?: string;
  areaSquares?: number;
}): SkillRangeInfo {
  const range = Math.max(0, skill.range ?? BASIC_ATTACK_RANGE);
  const target = skill.target === "area" ? ("area" as const) : ("unico" as const);
  const radius = target === "area" ? Math.max(1, skill.areaSquares ?? 1) : 0;
  return { range, target, radius };
}

/** Quem pode mover este participante na arena. */
export function canMoveParticipant(
  role: ArenaRole | null,
  selfId: string | null,
  participantId: string,
): boolean {
  if (role === "mestre") return true;
  // Sem papel definido não se move nada (a mesa exige escolher o papel).
  if (role !== "jogador") return false;
  return selfId !== null && selfId === participantId;
}

/** Custo em casas para ir de `from` até `to` (Manhattan). */
export function movementCost(from: ArenaPos, to: ArenaPos): number {
  return manhattan(from, to);
}
