import { useState } from "react";
import { RACES } from "@/data/races";
import { ALL_RACE_ITEMS, RACE_TIER_LABEL } from "@/data/race-unlock";
import type { InventoryItem } from "@/data/types";
import { Button } from "@/components/ui/button";

/**
 * Itens de raça para o mestre (desenho do Jota, 12/12/2026):
 * raças em lista compacta recolhível, 3 itens por raça em linhas
 * enxutas — nada de tela corrida. Fluxo: clica no item, escolhe
 * pra quem dar, envia. Publicar na loja fica como opção
 * secundária discreta dentro do item escolhido.
 *
 * Com `fixedTargetId` (slot do jogador), o destino já é aquele
 * personagem: clicar no item envia direto.
 */
export function RaceItemPicker({
  targets,
  fixedTargetId,
  onSend,
  onPublish,
}: {
  targets?: { id: string; name: string }[];
  fixedTargetId?: string;
  onSend: (item: InventoryItem, targetId: string) => void;
  onPublish?: (item: InventoryItem, price: number) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [price, setPrice] = useState(0);
  const [sent, setSent] = useState<string | null>(null);

  const selected = ALL_RACE_ITEMS.find((i) => i.id === selectedId) ?? null;
  const targetName = (id: string) =>
    targets?.find((t) => t.id === id)?.name ?? id;

  function pick(item: InventoryItem) {
    setSent(null);
    if (fixedTargetId) {
      onSend(item, fixedTargetId);
      setSent(`Enviado: ${item.name}`);
      return;
    }
    setSelectedId(item.id === selectedId ? "" : item.id);
  }

  return (
    <div className="space-y-1">
      {RACES.map((race) => (
        <details
          key={race.id}
          className="rounded-md bg-raised/60 px-2.5 py-1.5"
        >
          <summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm">
            <span className="font-medium">{race.name}</span>
            <span className="text-[10px] text-muted">
              {RACE_TIER_LABEL[race.tier]}
            </span>
          </summary>
          <div className="flex flex-wrap gap-1.5 pt-2 pb-1">
            {ALL_RACE_ITEMS.filter((i) =>
              i.id.startsWith(`race-item-${race.id}-`),
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pick(item)}
                className={`min-h-10 rounded-full border px-3 py-1 text-[13px] ${
                  selectedId === item.id
                    ? "border-est text-est"
                    : "border-line text-ink hover:border-muted"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
          {selected && !fixedTargetId &&
            selected.id.startsWith(`race-item-${race.id}-`) && (
              <SendPanel
                selected={selected}
                targets={targets}
                targetId={targetId}
                setTargetId={setTargetId}
                price={price}
                setPrice={setPrice}
                onPublish={onPublish}
                onSend={() => {
                  onSend(selected, targetId);
                  setSent(`Enviado: ${selected.name} → ${targetName(targetId)}`);
                  setSelectedId("");
                }}
                onPublished={() => {
                  onPublish?.(selected, price);
                  setSent(`Na loja: ${selected.name}`);
                  setSelectedId("");
                }}
              />
            )}
        </details>
      ))}

      {sent && (
        <p className="text-xs text-san" role="status">
          {sent}
        </p>
      )}
    </div>
  );
}

/** Passo "dar para quem?" — nasce junto do item tocado, não no fim da lista. */
function SendPanel({
  selected,
  targets,
  targetId,
  setTargetId,
  price,
  setPrice,
  onPublish,
  onSend,
  onPublished,
}: {
  selected: InventoryItem;
  targets?: { id: string; name: string }[];
  targetId: string;
  setTargetId: (id: string) => void;
  price: number;
  setPrice: (n: number) => void;
  onPublish?: (item: InventoryItem, price: number) => void;
  onSend: () => void;
  onPublished: () => void;
}) {
  return (
    <div className="mt-2 space-y-2 rounded-md border border-line bg-bg/60 p-3">
      <p className="text-sm">
        <span className="font-medium">{selected.name}</span>
        <span className="text-muted"> — dar para quem?</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {(targets ?? []).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTargetId(t.id)}
            className={`min-h-10 rounded-full border px-3 py-1 text-[13px] ${
              targetId === t.id
                ? "border-est text-est"
                : "border-line text-ink hover:border-muted"
            }`}
          >
            {t.name}
          </button>
        ))}
        {(targets ?? []).length === 0 && (
          <p className="text-xs text-muted">Nenhum personagem na mesa.</p>
        )}
      </div>
      <Button size="sm" className="min-h-10" disabled={!targetId} onClick={onSend}>
        Enviar
      </Button>
      {onPublish && (
        <details>
          <summary className="flex min-h-9 cursor-pointer items-center text-xs text-muted underline-offset-4 hover:underline">
            Publicar na loja
          </summary>
          <div className="flex items-center gap-2 pt-2">
            <input
              type="number"
              min="0"
              className="h-10 w-24 rounded-md border border-line bg-bg px-2 text-sm"
              value={price}
              onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
              aria-label="Preço na loja (Silver)"
            />
            <Button size="sm" variant="outline" className="min-h-10" onClick={onPublished}>
              Publicar
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
