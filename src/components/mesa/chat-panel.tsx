import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlatis } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ChatPanel({
  onSend,
  className,
  showHeader = true,
}: {
  onSend?: (text: string) => void;
  className?: string;
  showHeader?: boolean;
}) {
  const chat = usePlatis((s) => s.chat);
  const selfId = usePlatis((s) => s.selfId);
  const send = usePlatis((s) => s.sendChat);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  // Mensagem nova (ou abertura do painel): desce para a última.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length]);

  return (
    <div className={cn("panel flex h-[320px] flex-col overflow-hidden", className)}>
      {showHeader && (
        <div className="px-3 py-2 text-[10px] tracking-wide text-muted uppercase">Chat da mesa</div>
      )}
      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-auto px-3 py-2">
        {chat.length === 0 && <p className="text-xs text-muted">Nenhuma mensagem ainda.</p>}
        {chat.map((m) => (
          <div key={m.id} className={cn(m.fromId === selfId && "text-right")}>
            <div className="text-[11px] text-muted">{m.from}</div>
            <p className="text-sm break-words">{m.text}</p>
          </div>
        ))}
      </div>
      <form
        className="flex gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          send(text);
          onSend?.(text);
          setText("");
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Falar na mesa" />
        <Button type="submit" size="sm">
          Enviar
        </Button>
      </form>
    </div>
  );
}
