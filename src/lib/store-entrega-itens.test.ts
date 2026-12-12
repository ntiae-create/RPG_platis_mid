/**
 * Testes da entrega de itens mestre → player (12/12/2026).
 *
 * Relato do Jota: "a entrega de itens fica demorando ou às vezes
 * nem acontece (quando o mestre tentar dar algo pros players)".
 *
 * Causas encontradas:
 * 1. O painel de Negociações ("Dar item"/troca) disparava o evento
 *    `platis-trade`, mas NINGUÉM escutava: a proposta nunca saía do
 *    aparelho de quem enviou, o destinatário nunca via nem aceitava.
 * 2. A entrega direta (grantItem) sincronizava pelo canal "state"
 *    (não confiável, sem retransmissão) e o snapshot confiável era
 *    marcado como enviado mesmo quando o canal estava fechado e a
 *    mensagem era descartada em silêncio — só chegava na próxima
 *    mudança de estado, se chegasse.
 * 3. Ao reconectar, o player reenviava a própria ficha e o mestre
 *    sobrescrevia a cópia dele sem comparar versão — uma entrega
 *    feita enquanto o player estava fora era apagada.
 *
 * Estes testes simulam dois aparelhos com a mesma loja (resetAll
 * entre eles) e a mensagem P2P passando de um para o outro.
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/store-entrega-itens.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter } from "./stats.ts";
import type { Character, InventoryItem } from "../data/types.ts";
import type { TradeP2PMessage, TradeProposal } from "./trade/types.ts";

const api = () => usePlatis.getState();

const POTION: InventoryItem = {
  id: "potion-teste",
  name: "Poção de HP",
  rarity: "R",
  category: "consumível",
  effect: "potion:hp:20",
  desc: "Recupera até 20 pontos por uso.",
  price: 0,
  qty: 2,
};

function makeChar(name: string, inventory: InventoryItem[] = []): Character {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId: "guerreiro", affinityId: "luz",
  });
  return { ...ch, inventory: inventory.map((i) => ({ ...i })) };
}

/** Monta um "aparelho": loja zerada, self definido, personagens presentes. */
function device(self: Character, others: Character[], role: "mestre" | "jogador"): void {
  api().resetAll();
  api().setRole(role);
  api().addCharacter(structuredClone(self), true);
  for (const other of others) api().addCharacter(structuredClone(other), false);
}

function invQty(characterId: string, itemId: string): number {
  return api().characters[characterId]?.inventory.find((i) => i.id === itemId)?.qty ?? 0;
}

test("grantItem direto: mestre entrega e o inventário do player recebe na hora", () => {
  const master = makeChar("Mestre");
  const player = makeChar("Player");
  device(master, [player], "mestre");

  api().grantItem(player.id, { ...POTION, qty: 1 });
  assert.equal(invQty(player.id, POTION.id), 1);

  // Entregar de novo o mesmo item soma a quantidade.
  api().grantItem(player.id, { ...POTION, qty: 2 });
  assert.equal(invQty(player.id, POTION.id), 3);
});

test("presente (Negociações) atravessa aparelhos: proposta chega, player aceita, mestre aplica", () => {
  const master = makeChar("Mestre", [POTION]);
  const player = makeChar("Player");

  // Aparelho do mestre: cria a proposta de presente.
  device(master, [player], "mestre");
  const tradeId = api().createTradeProposal({
    kind: "gift",
    toCharacterId: player.id,
    fromItems: [{ itemId: POTION.id, qty: 1 }],
  });
  assert.ok(tradeId);
  const proposal = structuredClone(api().trades.find((t) => t.id === tradeId)!) as TradeProposal;
  const upsertMsg: TradeP2PMessage = { type: "trade-upsert", proposal };

  // Aparelho do player: sem a mensagem, ele não vê proposta nenhuma
  // (era o bug: o evento platis-trade não tinha ouvinte).
  device(player, [master], "jogador");
  assert.equal(api().trades.length, 0);
  api().receiveTradeMessage(structuredClone(upsertMsg));
  assert.equal(api().trades.length, 1);
  assert.equal(api().trades[0].status, "pending");

  // Player aceita: item entra no inventário dele.
  assert.equal(api().acceptTradeProposal(tradeId), true);
  assert.equal(invQty(player.id, POTION.id), 1);
  const accepted = structuredClone(api().trades.find((t) => t.id === tradeId)!) as TradeProposal;
  const acceptMsg: TradeP2PMessage = {
    type: "trade-accept",
    tradeId,
    byCharacterId: player.id,
    proposal: accepted,
  };

  // Aparelho do mestre de novo: proposta ainda pendente e item ainda
  // com ele até a mensagem de aceite chegar e ser aplicada.
  device(master, [player], "mestre");
  api().receiveTradeMessage(structuredClone(upsertMsg));
  assert.equal(invQty(master.id, POTION.id), 2);
  api().receiveTradeMessage(structuredClone(acceptMsg));
  assert.equal(invQty(master.id, POTION.id), 1, "mestre perde o item entregue");
  assert.equal(invQty(player.id, POTION.id), 1, "cópia do player no mestre ganha o item");
  assert.equal(api().trades.find((t) => t.id === tradeId)?.status, "accepted");

  // Aceite duplicado (reenvio ao reconectar) não transfere de novo.
  api().receiveTradeMessage(structuredClone(acceptMsg));
  assert.equal(invQty(master.id, POTION.id), 1);
  assert.equal(invQty(player.id, POTION.id), 1);
});

test("aceite que chega antes da proposta (ordem trocada entre aparelhos) ainda entrega", () => {
  const master = makeChar("Mestre", [POTION]);
  const player = makeChar("Player");

  device(master, [player], "mestre");
  const tradeId = api().createTradeProposal({
    kind: "gift",
    toCharacterId: player.id,
    fromItems: [{ itemId: POTION.id, qty: 1 }],
  })!;
  const proposal = structuredClone(api().trades.find((t) => t.id === tradeId)!) as TradeProposal;

  // Terceiro aparelho (ou o mestre após reload): recebe só o aceite,
  // com a proposta embutida, sem ter visto o upsert.
  device(master, [player], "mestre");
  assert.equal(api().trades.length, 0);
  api().receiveTradeMessage({
    type: "trade-accept",
    tradeId,
    byCharacterId: player.id,
    proposal: { ...proposal, status: "accepted", updatedAt: proposal.updatedAt + 1 },
  });
  assert.equal(invQty(master.id, POTION.id), 1);
  assert.equal(invQty(player.id, POTION.id), 1);
  assert.equal(api().trades.find((t) => t.id === tradeId)?.status, "accepted");

  // Upsert pendente atrasado não rebaixa o estado final.
  api().receiveTradeMessage({ type: "trade-upsert", proposal });
  assert.equal(api().trades.find((t) => t.id === tradeId)?.status, "accepted");
});

test("recusa e cancelamento remotos atualizam o estado sem transferir", () => {
  const master = makeChar("Mestre", [POTION]);
  const player = makeChar("Player");

  device(master, [player], "mestre");
  const tradeId = api().createTradeProposal({
    kind: "gift",
    toCharacterId: player.id,
    fromItems: [{ itemId: POTION.id, qty: 1 }],
  })!;
  const proposal = structuredClone(api().trades.find((t) => t.id === tradeId)!) as TradeProposal;

  // Player recusa no aparelho dele; a recusa chega ao mestre.
  device(player, [master], "jogador");
  api().receiveTradeMessage({ type: "trade-upsert", proposal: structuredClone(proposal) });
  api().rejectTradeProposal(tradeId);
  const rejected = structuredClone(api().trades.find((t) => t.id === tradeId)!) as TradeProposal;

  device(master, [player], "mestre");
  api().receiveTradeMessage({ type: "trade-upsert", proposal: structuredClone(proposal) });
  api().receiveTradeMessage({
    type: "trade-reject",
    tradeId,
    byCharacterId: player.id,
    proposal: rejected,
  });
  assert.equal(api().trades.find((t) => t.id === tradeId)?.status, "rejected");
  assert.equal(invQty(master.id, POTION.id), 2);
  assert.equal(invQty(player.id, POTION.id), 0);
});

test("ficha antiga reenviada ao reconectar não apaga a entrega do mestre", () => {
  const master = makeChar("Mestre");
  const player = makeChar("Player");
  device(master, [player], "mestre");

  // Mestre entrega enquanto o player está fora.
  api().grantItem(player.id, { ...POTION, qty: 1 });
  assert.equal(invQty(player.id, POTION.id), 1);
  const grantedCopy = structuredClone(api().characters[player.id]);

  // Player reconecta e reenvia a ficha dele, antiga (sem o item e
  // com carimbo anterior à entrega).
  const staleCopy: Character = {
    ...structuredClone(player),
    updatedAt: (grantedCopy.updatedAt ?? 0) - 1000,
  };
  assert.equal(api().receiveRemoteCharacter(staleCopy), false);
  assert.equal(invQty(player.id, POTION.id), 1, "entrega preservada");

  // Ficha mais nova que a cópia local (player usou algo offline) entra.
  const newerCopy: Character = {
    ...grantedCopy,
    inventory: [],
    updatedAt: (grantedCopy.updatedAt ?? 0) + 1000,
  };
  assert.equal(api().receiveRemoteCharacter(newerCopy), true);
  assert.equal(invQty(player.id, POTION.id), 0);
});
