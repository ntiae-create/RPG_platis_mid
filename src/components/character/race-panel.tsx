import { RACES } from "@/data/races";
import {
  RACE_TIER_LABEL,
  raceItemProgress,
} from "@/data/race-unlock";
import { usePlatis } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Lock } from "lucide-react";

/**
 * Raças (desenho do Jota, 12/12/2026): progresso dos 3 itens de
 * cada raça e mudança de raça. Pouco texto: nome, tier, x/3 e
 * botão de mudar quando os 3 itens estão na mochila. Mudar
 * consome os itens e o nível volta para 1.
 */
export function RacePanel() {
  const ch = usePlatis((s) => (s.selfId ? s.characters[s.selfId] : null));
  const accountUnlockedRaces = usePlatis((s) => s.accountUnlockedRaces);
  const changeRace = usePlatis((s) => s.changeRace);
  if (!ch) return null;

  const current = RACES.find((r) => r.id === ch.raceId);

  return (
    <section className="panel p-4">
      <h2 className="font-display text-2xl">Raças</h2>
      <p className="text-xs text-muted">
        Atual: {current?.name ?? ch.raceId}. Juntar os 3 itens de uma raça
        desbloqueia na conta e permite mudar — nível volta para 1.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {RACES.filter((r) => r.id !== ch.raceId).map((r) => {
          const progress = raceItemProgress(ch.inventory, r.id);
          const unlocked = accountUnlockedRaces.includes(r.id);
          return (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-md bg-raised px-3 py-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm">
                  <span className="font-medium">{r.name}</span>
                  {!unlocked && <Lock className="size-3.5 text-faint" />}
                  <span className="text-[10px] text-muted">
                    {RACE_TIER_LABEL[r.tier]}
                  </span>
                </div>
                <div className="truncate text-[11px] text-muted">
                  {progress.complete
                    ? "3/3 itens"
                    : `${progress.have}/3 · falta ${progress.missing
                        .map((item) => item.name)
                        .join(", ")}`}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={!progress.complete}
                onClick={() => {
                  if (
                    window.confirm(
                      `Mudar para ${r.name}? Consome os 3 itens e o nível volta para 1.`,
                    )
                  ) {
                    changeRace(ch.id, r.id);
                  }
                }}
              >
                Mudar
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
