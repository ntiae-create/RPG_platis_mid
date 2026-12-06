import type { Skill } from "@/data/types";

export type SkillP2PMessage =
  | {
      type: "skill-submitted";
      characterId: string;
      skill: Skill;
    }
  | {
      type: "skill-decision";
      characterId: string;
      skillId: string;
      action: "approve" | "reject" | "edit";
      edit?: Partial<Skill>;
    };

/**
 * Movimento na arena: o jogador move só o próprio personagem e avisa o
 * mestre, que aplica com autoridade (moveCombatParticipant) e depois
 * sincroniza todo mundo pelo snapshot de combate. Sem isso o movimento
 * local do jogador seria sobrescrito pelo próximo snapshot do mestre.
 */
export type CombatMoveP2PMessage = {
  type: "combat-move";
  characterId: string;
  x: number;
  y: number;
};
