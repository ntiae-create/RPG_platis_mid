import type { ChatMsg } from "@/data/types";

/**
 * Não lidas da bolha de chat: mensagens de outras pessoas que
 * chegaram depois da última vista (chat fechado). Mensagem própria
 * nunca conta. Se a última vista saiu do histórico (teto de 80),
 * conta as de outros que restaram.
 */
export function countUnreadChat(
  chat: ChatMsg[],
  lastSeenId: string | null,
  selfId: string | null,
): number {
  const seenIndex = lastSeenId ? chat.findIndex((m) => m.id === lastSeenId) : -1;
  const fresh = seenIndex >= 0 ? chat.slice(seenIndex + 1) : chat;
  return fresh.filter((m) => m.fromId !== selfId).length;
}
