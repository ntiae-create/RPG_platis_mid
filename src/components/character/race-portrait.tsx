import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Retrato de raça/personagem com silhueta de reserva: se a arte
 * ainda não existe (Fae, Kitsune masculino), mostra silhueta na
 * paleta do app em vez de imagem quebrada/card preto.
 */
export function RacePortrait({
  src,
  name,
  className,
}: {
  src: string;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (failed || !src) {
    return (
      <div
        aria-label={name}
        className={cn(
          "flex flex-col items-center justify-center gap-1 bg-gradient-to-b from-raised to-surface text-faint",
          className,
        )}
      >
        <UserRound className="size-10" strokeWidth={1.25} />
        <span className="font-display text-lg leading-none">{name}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className={cn(!className?.includes("object-") && "object-cover object-top", className)}
    />
  );
}
