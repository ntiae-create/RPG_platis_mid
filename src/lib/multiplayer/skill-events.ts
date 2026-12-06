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
 *
 * `playerName` é o nome declarado pelo jogador no seletor "Sou o..." —
 * o mestre resolve o nome (normalizado, igual aos kits) para o id do
 * personagem e só aceita o movimento se for o dono (ver
 * isAuthorizedCombatMove em combat-arena.ts). Sem o nome o mestre
 * liberaria qualquer um, porque no cliente dele o papel é "mestre".
 */
export type CombatMoveP2PMessage = {
  type: "combat-move";
  characterId: string;
  /** Nome declarado por quem enviou o movimento. */
  playerName: string;
  x: number;
  y: number;
};
