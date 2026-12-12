/**
 * Testes da mecânica do Domador — Laço Bestial por rank (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisões do Jota (12/12/2026):
 * - A fera tem HP PRÓPRIO por rank, como a marionete: o mestre decide
 *   o rank ao vincular (padrão D) e o HP base é a % do HP máximo do
 *   Domador, sempre arredondando pra cima (ceil). Tabela: E 10%,
 *   D 20%, C 30%, B 40%, A 50%, SR 60%, SSR 80%, UR 90%, LR 100%,
 *   EX 150% (a tabela completa é conferida no teste da Marionete).
 * - Os 20% de dano compartilhado (número da descrição) saem do HP da
 *   fera (parcela floor(20%), limitada ao HP que ela ainda tem).
 * - Enquanto a fera estiver VIVA, +2 AGI — sem checagem de distância
 *   (interpretação registrada: a fera virou um HP próprio, não um
 *   personagem na arena).
 * - HP da fera zerado → Fúria de Domador por 3 turnos (+3 ATK/+3 AGI).
 *   Vincular outra fera só depois que a atual cai (volta cheia no
 *   rank escolhido; descarta uma Fúria ainda ativa).
 *
 * Roda com o loader de alias (mesmo padrão dos demais testes de classe):
 *   node --test --loader /tmp/alias-loader.mjs scripts/domador.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as domadorModule from "../src/lib/passives/class-rules-c.ts";
import { emptyPassiveState } from "../src/lib/passives/index.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classDomadorShareDamage,
  classDomadorSetBond,
  classDomadorStatMods,
  classDomadorOnCreatureDefeated,
} = domadorModule;

// Dado determinístico nos resolvers (D20s vêm das opts).
Math.random = () => 0.5;

function domadorChar() {
  return {
    id: "dom-1",
    name: "Domador",
    raceId: "humano",
    classId: "domador",
    affinityId: "terra",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function targetChar(id = "tgt-1") {
  return {
    id,
    name: "Alvo",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyTarget(id = "gob-1") {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id,
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 50, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

/** Domador com fera vinculada e cheia (HP máximo 200, rank padrão D → 40). */
function bondedState(rank) {
  const st = emptyPassiveState();
  classDomadorSetBond(st, domadorChar(), 200, rank);
  return st;
}

function laco(st) {
  return st.entries.find((x) => x.id === "class:domador:laco");
}

/** Zera o HP da fera pela parcela e ativa a Fúria. */
function killBeast(st) {
  const r = classDomadorShareDamage(st, "dom-1", 100000);
  assert.equal(r.beastLost, true);
  return classDomadorOnCreatureDefeated(st, "dom-1");
}

describe("Domador — vínculo por rank (classDomadorSetBond)", () => {
  it("sem rank escolhido → padrão D (20% do HP máximo, ceil)", () => {
    const st = emptyPassiveState();
    const r = classDomadorSetBond(st, domadorChar(), 201);
    assert.deepEqual(r, { ok: true, rank: "D", beastMaxHp: 41 }); // ceil(40,2)
    assert.equal(laco(st).meta.rank, "D");
    assert.equal(laco(st).meta.beastHp, 41);
    assert.equal(laco(st).meta.beastMaxHp, 41);
  });

  it("rank escolhido pelo mestre define o HP (EX = 150%)", () => {
    const st = emptyPassiveState();
    const r = classDomadorSetBond(st, domadorChar(), 200, "EX");
    assert.deepEqual(r, { ok: true, rank: "EX", beastMaxHp: 300 });
    assert.equal(laco(st).meta.beastHp, 300);
  });

  it("com a fera viva não vincula outra (sem curar de graça)", () => {
    const st = bondedState();
    classDomadorShareDamage(st, "dom-1", 50); // fera 40 → 30
    assert.equal(classDomadorSetBond(st, domadorChar(), 200, "EX").ok, false);
    assert.equal(laco(st).meta.beastHp, 30);
    assert.equal(laco(st).meta.rank, "D");
  });

  it("não-Domador não cria vínculo", () => {
    const st = emptyPassiveState();
    assert.equal(classDomadorSetBond(st, targetChar("x-1"), 200).ok, false);
    assert.equal(st.entries.length, 0);
  });
});

describe("Domador — compartilhamento (classDomadorShareDamage)", () => {
  it("20% do dano sofrido sai do HP da fera (floor)", () => {
    const st = bondedState(); // fera rank D, HP 40
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 50), {
      share: 10, rank: "D", beastHp: 30, beastMaxHp: 40, beastLost: false,
    });
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 7), {
      share: 1, rank: "D", beastHp: 29, beastMaxHp: 40, beastLost: false,
    });
    assert.equal(classDomadorShareDamage(st, "dom-1", 4).share, 0);
    assert.equal(laco(st).meta.beastHp, 29);
  });

  it("parcela limitada ao HP que a fera ainda tem; zerar = derrotada", () => {
    const st = bondedState("E"); // fera rank E, HP 20
    const r = classDomadorShareDamage(st, "dom-1", 1000);
    assert.deepEqual(r, { share: 20, rank: "E", beastHp: 0, beastMaxHp: 20, beastLost: true });
  });

  it("sem vínculo → sem compartilhamento", () => {
    const st = emptyPassiveState();
    assert.equal(classDomadorShareDamage(st, "dom-1", 50).share, 0);
  });

  it("vínculo de outro personagem não conta", () => {
    const st = bondedState();
    assert.equal(classDomadorShareDamage(st, "outro", 50).share, 0);
  });
});

describe("Domador — mods de atributo (classDomadorStatMods)", () => {
  it("fera viva → +2 AGI (sem checagem de distância)", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorStatMods(st, domadorChar()), { agi: 2 });
  });

  it("em Fúria → +3 ATK/+3 AGI", () => {
    const st = bondedState();
    killBeast(st);
    assert.deepEqual(classDomadorStatMods(st, domadorChar()), { atk: 3, agi: 3 });
  });

  it("não-Domador → sem mods", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorStatMods(st, targetChar("x-1")), {});
  });

  it("sem vínculo nenhum → sem mods", () => {
    const st = emptyPassiveState();
    assert.deepEqual(classDomadorStatMods(st, domadorChar()), {});
  });
});

describe("Domador — Fúria ao perder a fera (classDomadorOnCreatureDefeated)", () => {
  it("HP da fera zerado ativa a Fúria por 3 turnos e encerra o vínculo", () => {
    const st = bondedState();
    const r = killBeast(st);
    assert.equal(r.activated, true);
    assert.match(r.note, /Fúria de Domador/);
    const e = laco(st);
    assert.equal(e.turnsRemaining, 3);
    assert.equal(e.meta.fury, true);
    assert.equal(e.meta.beastHp, 0);
    // Com a fera caída, não compartilha mais nada.
    assert.equal(classDomadorShareDamage(st, "dom-1", 50).share, 0);
  });

  it("fera ainda com HP → nada ativa", () => {
    const st = bondedState();
    assert.equal(classDomadorOnCreatureDefeated(st, "dom-1").activated, false);
  });

  it("segunda chamada não reativa (idempotente); sem vínculo, nada", () => {
    const st = bondedState();
    killBeast(st);
    assert.equal(classDomadorOnCreatureDefeated(st, "dom-1").activated, false);
    assert.equal(classDomadorOnCreatureDefeated(emptyPassiveState(), "dom-1").activated, false);
  });

  it("depois da queda, vincula outra fera cheia no rank escolhido (descarta a Fúria)", () => {
    const st = bondedState();
    killBeast(st);
    assert.equal(laco(st).meta.fury, true);
    const r = classDomadorSetBond(st, domadorChar(), 200, "A");
    assert.deepEqual(r, { ok: true, rank: "A", beastMaxHp: 100 });
    assert.equal(laco(st).meta.rank, "A");
    assert.equal(laco(st).meta.beastHp, 100);
    assert.equal(laco(st).meta.fury, undefined);
    assert.deepEqual(classDomadorStatMods(st, domadorChar()), { agi: 2 });
  });
});

describe("Domador — Laço/Fúria no PvP (resolveAttack, código real)", () => {
  it("fera viva → nota de +2 AGI", () => {
    const st = bondedState();
    const r = resolveAttack({
      attacker: domadorChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Laço Bestial: AGI +2 (fera viva)")));
  });

  it("sem fera → sem nota", () => {
    const r = resolveAttack({
      attacker: domadorChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: emptyPassiveState(),
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Laço Bestial")));
  });

  it("em Fúria → nota de +3/+3", () => {
    const st = bondedState();
    killBeast(st);
    const r = resolveAttack({
      attacker: domadorChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Fúria de Domador: ATK +3")));
  });
});

describe("Domador — Laço/Fúria no PvE (resolveEnemyAttack, código real)", () => {
  it("fera viva → nota de +2 AGI", () => {
    const st = bondedState();
    const r = resolveEnemyAttack({
      attacker: domadorChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Laço Bestial: AGI +2 (fera viva)")));
  });

  it("em Fúria → nota de +3/+3", () => {
    const st = bondedState();
    killBeast(st);
    const r = resolveEnemyAttack({
      attacker: domadorChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Fúria de Domador: ATK +3")));
  });

  it("inimigo atacante não ganha mods de Domador", () => {
    const st = bondedState();
    const r = resolveEnemyAttack({
      attacker: enemyTarget("gob-9"),
      defender: domadorChar(),
      kind: "physical",
      // Confronto com DEF (12/12/2026): ATK 1 do inimigo contra
      // DEF 8 do Domador — rolagem 14 acerta (15 × 13).
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Laço Bestial") || n.includes("Fúria de Domador")));
  });
});
