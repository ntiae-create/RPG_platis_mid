import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { ChatPanel } from "@/components/mesa/chat-panel";
import { countUnreadChat } from "@/lib/chat-unread";
import { usePlatis } from "@/lib/store";

/**
 * Chat da mesa em bolha flutuante (pedido do Jota, 12/12/2026):
 * botão circular no canto inferior direito, acima da navegação do
 * celular, em todas as abas da mesa. Tocar abre o chat sobreposto;
 * selo conta as não lidas com o chat fechado. Antes o chat só
 * existia na sidebar do desktop — no celular não havia acesso.
 */
export function ChatBubble({ onSend }: { onSend?: (text: string) => void }) {
  const chat = usePlatis((s) => s.chat);
  const selfId = usePlatis((s) => s.selfId);
  const [open, setOpen] = useState(false);
  const [lastSeenId, setLastSeenId] = useState<string | null>(null);
  const initializedRef = useRef(false);

  // Histórico que já existia ao entrar na mesa não vira selo.
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    setLastSeenId(chat[chat.length - 1]?.id ?? null);
    // Só na montagem: o histórico inicial é o ponto de partida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Chat aberto: tudo que chega já nasce lido.
  useEffect(() => {
    if (open) setLastSeenId(chat[chat.length - 1]?.id ?? null);
  }, [open, chat]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const unread = open ? 0 : countUnreadChat(chat, lastSeenId, selfId);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            aria-label="Fechar chat"
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <div className="panel absolute right-3 bottom-20 left-3 flex h-[min(70dvh,540px)] flex-col overflow-hidden sm:right-4 sm:left-auto sm:w-[380px] lg:bottom-6">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <span className="text-[10px] tracking-wide text-muted uppercase">Chat da mesa</span>
              <button
                type="button"
                aria-label="Fechar chat"
                onClick={() => setOpen(false)}
                className="flex size-8 items-center justify-center rounded-md text-muted hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <ChatPanel
              onSend={onSend}
              showHeader={false}
              className="h-auto min-h-0 flex-1 rounded-none shadow-none"
            />
          </div>
        </div>
      )}

      {!open && (
      <button
        type="button"
        aria-label={unread > 0 ? `Abrir chat, ${unread} não lidas` : "Abrir chat"}
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-20 z-40 flex size-12 items-center justify-center rounded-full border border-line bg-raised text-ink shadow-lg lg:right-6 lg:bottom-6 lg:size-14"
      >
        <MessageCircle className="size-6" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      )}
    </>
  );
}
