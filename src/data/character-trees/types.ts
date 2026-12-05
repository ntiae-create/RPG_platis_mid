/**
 * Árvores de personagem — uma árvore evolutiva por nome, no mesmo
 * formato do repositório arvore_platis (`src/data/types.ts`).
 *
 * O vínculo é pelo nome, igual aos kits (`getCharacterKit`): um
 * personagem da mesa com o nome "Ayles" usa a árvore do Ayles.
 */
import type { AffinityId, StatKey } from "@/data/types";

export type TreeNodeKind =
  | "origin"
  | "skill"
  | "attr"
  | "convergence"
  | "awaken"
  | "passive_future";

export interface TreeNodeDef {
  id: string;
  label: string;
  description: string;
  kind: TreeNodeKind;
  requires: string[];
  x: number;
  y: number;
  attrChoice?: boolean;
  /** Estágio do nó dentro do seu ramo (1 = básico, 2 = intermediário, 3 = auge). */
  stage?: number;
  /**
   * Custo em pontos de raízes para desbloquear o nó. 1 ponto = 1 nó.
   * A Raiz custa 0 (já vem desbloqueada). Pontos de raízes são ganhos
   * em missões — só as missões que têm ponto de raiz como recompensa
   * pagam 1 ponto.
   */
  cost?: number;
  /** Bônus de status do nó. "chosen" = o atributo escolhido no nó de atributo do ramo. */
  attrBonus?: { attr: StatKey | "chosen"; value: number };
  progressGrant?: number;
  progressTrack?: string;
  awakenOptions?: { id: string; label: string; description: string }[];
  futureOnly?: boolean;
}

export interface TreeTrackDef {
  id: string;
  label: string;
  max: number;
  unlocksAwaken?: string;
}

export interface CharacterTree {
  id: string;
  characterName: string;
  raceId: string;
  classId: string;
  affinityId: AffinityId;
  title: string;
  status: "ready" | "in_development";
  nodes: TreeNodeDef[];
  tracks: TreeTrackDef[];
}

export function comboKey(raceId: string, classId: string, affinityId: string): string {
  return `${raceId}__${classId}__${affinityId}`;
}
