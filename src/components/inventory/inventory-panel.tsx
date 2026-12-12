import { Button } from "@/components/ui/button";
import { inventorySlots, MYSTERY_BOX_SILVER, STAT_LABELS } from "@/data/progression";
import type { StatKey } from "@/data/types";
import { usePlatis } from "@/lib/store";
import { NegotiationsPanel } from "@/components/trade/negotiations-panel";

const EQUIP = ["arma", "armadura", "botas", "reliquia", "colar"] as const;

/** Bônus de atributo do item, ex.: "+4 ATK · +3 DEF". Vazio se não tiver. */
function bonusText(bonus: Partial<Record<StatKey, number>> | undefined): string {
  if (!bonus) return "";
  return (Object.entries(bonus) as [StatKey, number][])
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `${v > 0 ? "+" : ""}${v} ${STAT_LABELS[k]}`)
    .join(" · ");
}

/** Cor do selo de raridade (mesma família da moldura do card). */
const RARITY_COLOR: Record<string, string> = {
  R: "#9a9588",
  SR: "#d9b45c",
  SSR: "#dfe6ee",
  UR: "#b48fd6",
  "UR MÁX.": "#c99ae0",
  LR: "#e07a6a",
  "LR EXTRA": "#e8c87a",
};

function RaritySeal({ rarity }: { rarity?: string }) {
  if (!rarity) return null;
  const color = RARITY_COLOR[rarity] ?? "#9a9588";
  return (
    <span
      className="ml-1.5 rounded-full border px-1.5 py-px align-middle text-[10px] font-semibold"
      style={{ color, borderColor: color }}
    >
      {rarity}
    </span>
  );
}


export function InventoryPanel() {
  const ch = usePlatis((s) => (s.selfId ? s.characters[s.selfId] : null));
  const buy = usePlatis((s) => s.buyMysteryBox);
  const equip = usePlatis((s) => s.equipItem);
  const unequip = usePlatis((s) => s.unequipItem);
  const discard = usePlatis((s) => s.discardItem);
  const useItem = usePlatis((s) => s.useItem);
  const shopCatalog = usePlatis((s) => s.shopCatalog || []);
  const buyFromShop = usePlatis((s) => s.buyFromShop);
  const selfId = usePlatis((s) => s.selfId);
  const spend = usePlatis((s) => s.spendAttr);
  if (!ch) return null;
  const cap = inventorySlots(ch.level);
  const combat: StatKey[] = ["atk", "atkMgc", "def", "res", "agi", "int"];
  const pool: StatKey[] = ["hp", "mp", "est"];

  return (
    <div className="space-y-6">
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="panel p-4">
        <h2 className="font-display text-2xl">Equipamento</h2>
        <ul className="mt-3 space-y-2">
          {EQUIP.map((k) => (
            <li key={k} className="flex justify-between rounded-md bg-raised px-3 py-2 text-sm">
              <span className="capitalize text-muted">{k}</span>
              <div className="flex items-center gap-2"><span>{ch.equipment[k]?.name ?? "—"}<RaritySeal rarity={ch.equipment[k]?.rarity} />{bonusText(ch.equipment[k]?.bonus) && <span className="ml-1 text-[11px] text-est">{bonusText(ch.equipment[k]?.bonus)}</span>}</span>{ch.equipment[k] && <Button size="sm" variant="outline" onClick={() => unequip(k)}>Tirar</Button>}</div>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {(
            [
              ["Bronze", ch.currency.bronze],
              ["Silver", ch.currency.silver],
              ["Gold", ch.currency.gold],
              ["Platinum", ch.currency.platinum],
            ] as const
          ).map(([n, v]) => (
            <div key={n} className="rounded-md bg-raised px-2 py-2">
              <div className="text-[10px] text-muted">{n}</div>
              <div className="tabular font-medium">{v}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">1 Silver = 80 Bronze · 1 Gold = 105 Silver · 1 Platinum = 1.000 Gold</p>
        <Button className="mt-3" variant="secondary" onClick={buy}>
          Mystery Box · {MYSTERY_BOX_SILVER} Silver
        </Button>
      </div>

      <div className="panel p-4">
        <h2 className="font-display text-2xl">Mochila</h2>
        <p className="text-xs text-muted">
          {ch.inventory.length}/{cap} slots · +10 a cada 5 níveis
        </p>
        <ul className="mt-3 space-y-2">
          {ch.inventory.length === 0 && <li className="text-sm text-muted">Vazia.</li>}
          {ch.inventory.map((it) => (
            <li key={it.id} className="flex items-center justify-between rounded-md bg-raised px-3 py-2">
              <div>
                <div className="text-sm">{it.name}<RaritySeal rarity={it.rarity} /></div>
                {!it.effect?.startsWith("race-change:") && (
                  <div className="text-[11px] text-muted">{it.desc}</div>
                )}
                {bonusText(it.bonus) && <div className="text-[11px] text-est">{bonusText(it.bonus)} ao equipar</div>}
              </div>
              <div className="flex items-center gap-2">
                <>{it.effect?.match(/^potion:(hp|mp|est|san):(\d+)$/i) && <Button size="sm" variant="secondary" onClick={() => useItem(it.id)}>Usar</Button>}
                {it.slot && (
                  <Button size="sm" variant="outline" onClick={() => equip(it.id)}>
                    Equipar
                  </Button>
                )}</>
                <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`Descartar "${it.name}"?`)) discard(it.id); }}>
                  Descartar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="panel p-4 lg:col-span-2">
        <h2 className="font-display text-2xl">Progressão</h2>
        <p className="text-xs text-muted">
          Nível máximo 150. Cada nível: +3 atributos e +2 Sanidade. A cada 5 níveis: +8 para HP / MP / EST.
        </p>
        {ch.attrPoints > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {combat.map((k) => (
              <Button key={k} size="sm" variant="secondary" onClick={() => spend(k)}>
                +1 {STAT_LABELS[k]}
              </Button>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted">{ch.attrPoints} pontos de atributo</p>
        {ch.poolPoints > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {pool.map((k) => (
              <Button key={k} size="sm" variant="outline" onClick={() => spend(k, true)}>
                +1 {STAT_LABELS[k]} (pool)
              </Button>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted">{ch.poolPoints} pontos de pool</p>
      </div>

      <div className="panel p-4 lg:col-span-2">
        <h2 className="font-display text-2xl">Loja do Mestre</h2>
        <p className="text-xs text-muted">Itens do mestre. Preço em Bronze / Silver / Gold / Platinum (precisa ter cada moeda pedida).</p>
        {shopCatalog.length === 0 && <p className="mt-3 text-sm text-muted">Loja vazia no momento.</p>}
        <ul className="mt-3 space-y-2">
          {shopCatalog.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-raised px-3 py-2">
              <div>
                <div className="text-sm">{it.name}<RaritySeal rarity={it.rarity} /></div>
                {!it.effect?.startsWith("race-change:") && (
                  <div className="text-[11px] text-muted">{it.desc}</div>
                )}
                {bonusText(it.bonus) && <div className="text-[11px] text-est">{bonusText(it.bonus)} ao equipar</div>}
                <div className="text-[11px]">B{it.priceCurrency?.bronze ?? 0} · S{it.priceCurrency?.silver ?? it.price ?? 0} · G{it.priceCurrency?.gold ?? 0} · P{it.priceCurrency?.platinum ?? 0}{it.slot ? " · " + it.slot : ""}</div>
              </div>
              <Button
                size="sm"
                disabled={!selfId}
                onClick={() => {
                  if (!selfId) return;
                  const ok = buyFromShop(selfId, it.id);
                  if (!ok) window.alert("Moedas insuficientes ou item indisponível.");
                }}
              >
                Comprar
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
      <section className="panel p-4">
        <h2 className="font-display text-2xl">Negociações</h2>
        <p className="mb-3 text-xs text-muted">
          Troca e envio de itens entre personagens da mesa.
        </p>
        <NegotiationsPanel />
      </section>
    </div>
  );
}
