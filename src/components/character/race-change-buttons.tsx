import { RACES, RACE_BY_ID } from "@/data/races";
import { completeRaceChanges } from "@/data/race-unlock";
import { usePlatis } from "@/lib/store";
import { Button } from "@/components/ui/button";

/**
 * Mudança de raça na ficha (desenho do Jota, 12/12/2026): o
 * player não vê lista de raças nem quais itens faltam. Só quando
 * já tem os 3 itens completos de uma raça aparece o botão de
 * mudar para ela. Sem os 3, nada aparece.
 */
export function RaceChangeButtons() {
  const ch = usePlatis((s) => (s.selfId ? s.characters[s.selfId] : null));
  const changeRace = usePlatis((s) => s.changeRace);
  if (!ch) return null;

  const ready = completeRaceChanges(ch.inventory, ch.raceId);
  if (ready.length === 0) return null;

  return (
    <section className="panel mb-4 space-y-2 p-4">
      {ready.map((raceId) => {
        const race = RACE_BY_ID[raceId] ?? RACES.find((r) => r.id === raceId);
        return (
          <Button
            key={raceId}
            className="w-full"
            onClick={() => {
              if (
                window.confirm(
                  `Mudar para ${race?.name ?? raceId}? Consome os 3 itens e o nível volta para 1.`,
                )
              ) {
                changeRace(ch.id, raceId);
              }
            }}
          >
            Mudar para {race?.name ?? raceId}
          </Button>
        );
      })}
    </section>
  );
}
