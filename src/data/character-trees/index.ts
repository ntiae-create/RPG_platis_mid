import type { Character } from "@/data/types";
import { normalizeCharName } from "@/data/character-kits/types";
import { AYLES_TREE } from "./ayles";
import { CARRARA_TREE } from "./carrara";
import { RANDEL_TREE } from "./randel";
import { THEO_TREE } from "./theo";
import type { CharacterTree, TreeNodeDef } from "./types";

/** Todas as árvores registradas — uma por nome de personagem. */
export const CHARACTER_TREES: CharacterTree[] = [AYLES_TREE, CARRARA_TREE, RANDEL_TREE, THEO_TREE];

/**
 * A árvore do personagem, pelo nome — mesmo vínculo dos kits
 * (`getCharacterKit`). Sem nome igual, sem árvore (null).
 */
export function getCharacterTree(ch: Pick<Character, "name" | "id">): CharacterTree | null {
  const n = normalizeCharName(ch.name);
  return CHARACTER_TREES.find((t) => normalizeCharName(t.characterName) === n) ?? null;
}

export function getTreeByCharacter(name: string): CharacterTree | null {
  const normalized = normalizeCharName(name);
  return CHARACTER_TREES.find((t) => normalizeCharName(t.characterName) === normalized) ?? null;
}

export function getTreeByCombo(raceId: string, classId: string, affinityId: string): CharacterTree | null {
  return (
    CHARACTER_TREES.find(
      (t) => t.raceId === raceId && t.classId === classId && t.affinityId === affinityId,
    ) ?? null
  );
}

/** Custo total em pontos de raízes para zerar a árvore (Raiz grátis). */
export function treeTotalCost(tree: CharacterTree): number {
  return tree.nodes.reduce((sum, n) => sum + (n.cost ?? 0), 0);
}

export type TreeUnlockCheck =
  | { ok: true }
  | { ok: false; reason: "node-not-found" | "already-unlocked" | "missing-requirement" | "not-enough-points" };

/**
 * Pode desbloquear este nó? A Raiz ("origin") já nasce desbloqueada e
 * conta como pré-requisito. O Despertar só abre com os 3 ramos no
 * máximo — isso já vem nos `requires` da convergência e do Despertar.
 */
export function canUnlockTreeNode(
  tree: CharacterTree,
  unlockedIds: string[],
  rootPoints: number,
  nodeId: string,
): TreeUnlockCheck {
  const node = tree.nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, reason: "node-not-found" };
  if (node.kind === "origin") return { ok: false, reason: "already-unlocked" };
  if (unlockedIds.includes(nodeId)) return { ok: false, reason: "already-unlocked" };
  const missing = node.requires.filter((r) => r !== "origin" && !unlockedIds.includes(r));
  if (missing.length > 0) return { ok: false, reason: "missing-requirement" };
  if (rootPoints < (node.cost ?? 1)) return { ok: false, reason: "not-enough-points" };
  return { ok: true };
}

/** Nós que o personagem pode desbloquear agora (com os pontos que tem). */
export function unlockableTreeNodes(
  tree: CharacterTree,
  unlockedIds: string[],
  rootPoints: number,
): TreeNodeDef[] {
  return tree.nodes.filter((n) => canUnlockTreeNode(tree, unlockedIds, rootPoints, n.id).ok);
}

export * from "./types";
export { AYLES_TREE, CARRARA_TREE, RANDEL_TREE, THEO_TREE };
