import type { Character } from "@/data/types";

/**
 * Sincronização da ficha do próprio player (12/12/2026).
 *
 * Antes, a ficha só era enviada quando um peer conectava. Usar uma
 * poção depois disso curava no aparelho do player, mas o mestre
 * continuava vendo o HP antigo. A mesa agora observa a própria
 * ficha e publica qualquer mudança pelo canal confiável; se nenhum
 * peer estiver pronto, o `onPeerReady` envia a versão atual ao
 * conectar/reconectar.
 */
export function characterSyncFingerprint(
  character: Character | null | undefined,
): string | null {
  return character ? JSON.stringify(character) : null;
}

export function nextOwnCharacterToPublish(
  previousFingerprint: string | null,
  state: { selfId: string | null; characters: Record<string, Character> },
): { character: Character; fingerprint: string } | null {
  if (!state.selfId) return null;
  const character = state.characters[state.selfId];
  if (!character) return null;
  const fingerprint = characterSyncFingerprint(character)!;
  if (fingerprint === previousFingerprint) return null;
  return { character, fingerprint };
}

/**
 * Snapshot de combate do mestre não pode apagar uma ficha local
 * mais nova. Sem isso, beber uma poção e receber em seguida um
 * snapshot montado da cópia antiga do mestre desfazia a cura (e
 * devolvia a poção) no aparelho do player.
 */
export function mergeSnapshotCharacters(
  current: Record<string, Character>,
  incoming: Record<string, Character> | undefined,
): Record<string, Character> {
  if (!incoming) return current;
  const merged = { ...current };
  for (const [id, character] of Object.entries(incoming)) {
    const local = merged[id];
    const localUpdatedAt =
      typeof local?.updatedAt === "number" ? local.updatedAt : null;
    const incomingUpdatedAt =
      typeof character.updatedAt === "number" ? character.updatedAt : null;
    if (
      local &&
      localUpdatedAt !== null &&
      (incomingUpdatedAt === null || incomingUpdatedAt < localUpdatedAt)
    ) {
      continue;
    }
    merged[id] = character;
  }
  return merged;
}
