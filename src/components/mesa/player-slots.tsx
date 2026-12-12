import { CharacterCard } from "@/components/character/character-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RACES } from "@/data/races";
import { ALL_RACE_ITEMS } from "@/data/race-unlock";
import { CLASSES } from "@/data/classes";
import type { Character, InventoryItem } from "@/data/types";
import { usePlatis } from "@/lib/store";
import { Gift, UserPlus } from "lucide-react";
import { useState } from "react";

const ITEM_TEMPLATES: Record<
  NonNullable<InventoryItem["slot"]>,
  Record<
    NonNullable<InventoryItem["tier"]>,
    {
      name: string;
      desc: string;
      price: number;
      bonus: NonNullable<InventoryItem["bonus"]>;
    }
  >
> = {
  arma: {
    basic: {
      name: "Arma Básica",
      desc: "Arma simples.",
      price: 30,
      bonus: { atk: 1 },
    },
    medium: {
      name: "Arma Média",
      desc: "Arma de qualidade superior.",
      price: 40 * 80,
      bonus: { atk: 2 },
    },
    rare: {
      name: "Arma Rara",
      desc: "Arma rara e poderosa.",
      price: 3 * 105 * 80,
      bonus: { atk: 4 },
    },
  },
  armadura: {
    basic: {
      name: "Armadura Básica",
      desc: "Proteção simples.",
      price: 30,
      bonus: { def: 1 },
    },
    medium: {
      name: "Armadura Média",
      desc: "Proteção reforçada.",
      price: 40 * 80,
      bonus: { def: 2 },
    },
    rare: {
      name: "Armadura Rara",
      desc: "Proteção rara e resistente.",
      price: 3 * 105 * 80,
      bonus: { def: 4 },
    },
  },
  botas: {
    basic: {
      name: "Botas Básicas",
      desc: "Botas simples.",
      price: 30,
      bonus: { agi: 1 },
    },
    medium: {
      name: "Botas Médias",
      desc: "Botas aprimoradas.",
      price: 40 * 80,
      bonus: { agi: 2 },
    },
    rare: {
      name: "Botas Raras",
      desc: "Botas raras e ágeis.",
      price: 3 * 105 * 80,
      bonus: { agi: 4 },
    },
  },
  colar: {
    basic: {
      name: "Colar Básico",
      desc: "Colar simples que aumenta HP e MP.",
      price: 30,
      bonus: { hp: 3, mp: 3 },
    },
    medium: {
      name: "Colar Médio",
      desc: "Colar aprimorado que aumenta HP e MP.",
      price: 40 * 80,
      bonus: { hp: 6, mp: 6 },
    },
    rare: {
      name: "Colar Raro",
      desc: "Colar raro que aumenta bastante HP e MP.",
      price: 3 * 105 * 80,
      bonus: { hp: 12, mp: 12 },
    },
  },
  reliquia: {
    basic: {
      name: "Relíquia Básica",
      desc: "Relíquia simples que aumenta INT.",
      price: 30,
      bonus: { int: 2 },
    },
    medium: {
      name: "Relíquia Média",
      desc: "Relíquia aprimorada.",
      price: 40 * 80,
      bonus: { int: 4 },
    },
    rare: {
      name: "Relíquia Rara",
      desc: "Relíquia rara e poderosa.",
      price: 3 * 105 * 80,
      bonus: { int: 8 },
    },
  },
};

const SLOT_LABELS: Record<NonNullable<InventoryItem["slot"]>, string> = {
  arma: "Arma",
  armadura: "Armadura",
  botas: "Botas",
  colar: "Colar",
  reliquia: "Relíquia",
};

const TIER_LABELS: Record<NonNullable<InventoryItem["tier"]>, string> = {
  basic: "Básico",
  medium: "Médio",
  rare: "Raro",
};

function GiveItem({ characterId }: { characterId: string }) {
  const grantItem = usePlatis((s) => s.grantItem);

  const [open, setOpen] = useState(false);
  const [slot, setSlot] =
    useState<NonNullable<InventoryItem["slot"]>>("arma");
  const [tier, setTier] =
    useState<NonNullable<InventoryItem["tier"]>>("basic");
  const [qty, setQty] = useState(1);

  const template = ITEM_TEMPLATES[slot][tier];

  function give() {
    const item: InventoryItem = {
      id: `item-${slot}-${tier}-${Date.now()}`,
      name: template.name,
      desc: template.desc,
      qty: Math.max(1, qty),
      slot,
      tier,
      price: template.price,
      bonus: template.bonus,
    };

    grantItem(characterId, item);
    setOpen(false);
    setQty(1);
  }

  if (!open) {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
      >
        <Gift className="size-4" />
        Entregar item
      </Button>
    );
  }

  return (
    <div className="mt-2 space-y-2 rounded-md border border-line bg-raised p-2">
      <p className="text-[10px] tracking-wide text-muted uppercase">
        Entregar item
      </p>

      <select
        className="h-10 w-full rounded-md bg-bg px-2 text-sm"
        value={slot}
        onChange={(e) =>
          setSlot(
            e.target.value as NonNullable<InventoryItem["slot"]>,
          )
        }
      >
        {Object.keys(SLOT_LABELS).map((key) => (
          <option key={key} value={key}>
            {SLOT_LABELS[key as NonNullable<InventoryItem["slot"]>]}
          </option>
        ))}
      </select>

      <select
        className="h-10 w-full rounded-md bg-bg px-2 text-sm"
        value={tier}
        onChange={(e) =>
          setTier(
            e.target.value as NonNullable<InventoryItem["tier"]>,
          )
        }
      >
        {Object.keys(TIER_LABELS).map((key) => (
          <option key={key} value={key}>
            {TIER_LABELS[key as NonNullable<InventoryItem["tier"]>]}
          </option>
        ))}
      </select>

      <Input
        type="number"
        min={1}
        value={qty}
        onChange={(e) =>
          setQty(Math.max(1, Number(e.target.value) || 1))
        }
      />

      <div className="rounded-md border border-line p-2">
        <p className="text-sm font-medium">{template.name}</p>
        <p className="text-xs text-muted">{template.desc}</p>
        <p className="text-xs text-muted">
          Bônus: {Object.entries(template.bonus)
            .map(([key, value]) => `+${value} ${key.toUpperCase()}`)
            .join(" · ")}
        </p>
      </div>

      <div className="flex gap-2">
        <Button size="sm" onClick={give}>
          Entregar
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => setOpen(false)}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/**
 * Entrega de item de raça (desbloqueio/mudança): o mestre entrega
 * um dos 3 itens específicos de uma raça. Sem troca livre de
 * raça — mudar é do player, consumindo os 3 itens.
 */
function GiveRaceItem({ characterId }: { characterId: string }) {
  const grantItem = usePlatis((s) => s.grantItem);
  const [itemId, setItemId] = useState("");
  const item = ALL_RACE_ITEMS.find((i) => i.id === itemId);

  return (
    <div className="flex gap-1.5">
      <select
        className="h-11 min-w-0 flex-1 rounded-md bg-raised px-2 text-sm"
        value={itemId}
        onChange={(e) => setItemId(e.target.value)}
      >
        <option value="">Item de raça</option>
        {RACES.map((race) => (
          <optgroup key={race.id} label={race.name}>
            {ALL_RACE_ITEMS.filter((i) =>
              i.id.startsWith(`race-item-${race.id}-`),
            ).map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <Button
        size="sm"
        variant="outline"
        disabled={!item}
        onClick={() => {
          if (item) grantItem(characterId, { ...item });
        }}
      >
        Entregar
      </Button>
    </div>
  );
}

export function PlayerSlots({
  p2pPeers,
  remoteCharacters = {},
  onKickPeer,
}: {
  p2pPeers: {
    id: string;
    name: string;
    role: "mestre" | "jogador";
    connectionState: string;
  }[];
  remoteCharacters?: Record<string, Character>;
  onKickPeer: (peerId: string) => void;
  onPatchRemoteCharacter?: (characterId: string, patch: Partial<Character>) => void;
}) {
  const slots = usePlatis((s) => s.slots);
  const characters = usePlatis((s) => s.characters);
  const grantXp = usePlatis((s) => s.grantXp);
  const grantBrasao = usePlatis((s) => s.grantBrasaoXp);
  const patchCharacter = usePlatis((s) => s.patchCharacter);
  const removeCharacter = usePlatis((s) => s.removeCharacter);
  const centerOn = usePlatis((s) => s.centerOn);
  const selectFighter = usePlatis((s) => s.selectFighter);
  const seedDemo = usePlatis((s) => s.seedDemo);
  const role = usePlatis((s) => s.role);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">Oito slots</h2>
        {role === "mestre" && (
          <Button size="sm" variant="secondary" onClick={seedDemo}>
            <UserPlus className="size-4" /> Demo
          </Button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((id, i) => {
          const ch = id ? characters[id] : null;
          const peer = ch ? null : p2pPeers.find((p) => remoteCharacters[p.id]?.id === id);
          const remoteCharacter = peer ? remoteCharacters[peer.id] ?? null : null;
          return (
            <div key={i} className="panel p-2">
              <p className="px-1 pb-2 text-[10px] tracking-wide text-muted uppercase">
                Slot {i + 1}
              </p>
              {ch ? (
                <div className="space-y-2">
                  <CharacterCard character={ch} compact />
                  <div className="flex flex-wrap gap-1.5">
                    {ch.isMaster ? (
                      <MasterXpTools characterId={ch.id} />
                    ) : (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => grantXp(ch.id, 100)}>
                          +100 XP
                        </Button>
                        <BrasaoXpTools characterId={ch.id} />
                      </>
                    )}
                    <Button size="sm" variant="outline" onClick={() => centerOn(ch.id)}>
                      Centralizar
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => selectFighter("attacker", ch.id)}>
                      Atacante
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => selectFighter("defender", ch.id)}>
                      Defensor
                    </Button>
                    <GiveItem characterId={ch.id} />
                    {ch.isDemo ? (
                      <Button size="sm" variant="outline" onClick={() => removeCharacter(ch.id)}>
                        Remover Demo
                      </Button>
                    ) : (
                      <Button size="sm" variant="danger" onClick={() => removeCharacter(ch.id)}>
                        Excluir jogador
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {/* Raça não troca livre: mudar é do player,
                        consumindo os 3 itens da raça alvo. */}
                    <div className="flex h-11 items-center rounded-md bg-raised px-2 text-sm">
                      {RACES.find((r) => r.id === ch.raceId)?.name ?? ch.raceId}
                    </div>
                    <select
                      className="h-11 w-full rounded-md bg-raised px-2 text-sm"
                      value={ch.classId}
                      onChange={(e) => patchCharacter(ch.id, { classId: e.target.value })}
                    >
                      {CLASSES.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <GiveRaceItem characterId={ch.id} />
                </div>
              ) : peer ? (
                remoteCharacter ? (
                  <div className="space-y-2">
                    <CharacterCard character={remoteCharacter} compact />
                    <p className="text-xs text-muted">Online · {peer.connectionState}</p>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => onKickPeer(peer.id)}
                    >
                      Expulsar da mesa
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => removeCharacter(remoteCharacter.id)}
                    >
                      Excluir jogador
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-md border border-line p-4">
                    <p className="font-medium">{peer.name || "Jogador conectado"}</p>
                    <p className="text-xs text-muted">{peer.role} · {peer.connectionState}</p>
                  </div>
                )
              ) : (
                <p className="px-1 py-6 text-center text-sm text-muted">Vazio</p>
              )}
            </div>
          );
        })}
      </div>
      <XpTools />
    </div>
  );
}

function MasterXpTools({ characterId }: { characterId: string }) {
  const grantXp = usePlatis((s) => s.grantXp);
  const grantBrasao = usePlatis((s) => s.grantBrasaoXp);
  const [xpAmount, setXpAmount] = useState(100);
  const [brasaoAmount, setBrasaoAmount] = useState(3000);

  return (
    <div className="flex w-full flex-wrap items-end gap-1.5">
      <div className="flex items-end gap-1.5">
        <Input
          type="number"
          min={1}
          value={xpAmount}
          onChange={(e) => setXpAmount(Math.max(1, Number(e.target.value) || 1))}
          className="h-9 w-24"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => grantXp(characterId, xpAmount)}
        >
          + XP Mestre
        </Button>
      </div>
      <div className="flex items-end gap-1.5">
        <Input
          type="number"
          min={0}
          value={brasaoAmount}
          onChange={(e) => setBrasaoAmount(Math.max(0, Number(e.target.value) || 0))}
          className="h-9 w-24"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => grantBrasao(characterId, brasaoAmount)}
        >
          + Brasão XP
        </Button>
      </div>
    </div>
  );
}

function BrasaoXpTools({ characterId }: { characterId: string }) {
  const grantBrasao = usePlatis((s) => s.grantBrasaoXp);
  const [amount, setAmount] = useState(3000);

  return (
    <div className="flex flex-wrap items-end gap-1.5">
      <Input
        type="number"
        min={0}
        value={amount}
        onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
        className="h-9 w-28"
      />
      <Button
        size="sm"
        variant="secondary"
        onClick={() => grantBrasao(characterId, amount)}
      >
        + Brasão XP
      </Button>
    </div>
  );
}

function XpTools() {
  const award = usePlatis((s) => s.awardCombatXp);
  const setAmt = usePlatis((s) => s.setCombatXpAward);
  const amt = usePlatis((s) => s.combatXpAward);
  return (
    <div className="panel flex flex-wrap items-end gap-2 p-3">
      <div className="flex-1">
        <p className="mb-1 text-[10px] tracking-wide text-muted uppercase">XP de combate</p>
        <Input
          type="number"
          min={0}
          value={amt}
          onChange={(e) => setAmt(Number(e.target.value))}
        />
      </div>
      <Button onClick={award}>Conceder a todos</Button>
    </div>
  );
}
