/**
 * Testes da mecânica do Dançarino — Dança da Morte (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts, com o agregador em class-rules-a.ts)
 * e os dois resolvers de combate (src/lib/combat.ts) — PvP (resolveAttack)
 * e PvE (resolveEnemyAttack).
 *
 * Decisões do Jota (11/12/2026):
 * - O +2 AGI é PRA CADA ATAQUE (após mover no turno): mover no turno marca
 *   a flag `moved`; cada ataque feito depois disso recebe +2 AGI (fixo por
 *   ataque, sem acumular +2 a cada ataque).
 * - "Continuar o movimento" É ACERTAR O PRÓXIMO GOLPE: após atacar tendo
 *   se movido no turno, o Dançarino pode encadear imediatamente o próximo
 *   golpe, em vez de gastar as casas restantes andando. O motor não tem
 *   limite de 1 ataque/turno e atacar nunca trava o movimento — o
 *   encadeamento é o próximo golpe com o +2 AGI, anunciado no log visível
 *   (1x por turno).
 * - Imunidade: enquanto a Dança da Morte está ativa, efeitos que reduzem
 *   AGI (Lentidão, Frio, Resfriado) não se aplicam nele.
 *
 * Extra encontrado na implementação: o +2 AGI da própria Dança (a
 * descrição concede +30% de dano físico, +2 AGI e imunidade) não estava
 * ligado em lugar nenhum — entra no mesmo agregador (+2 com a Dança
 * ativa, somando +4 com o Passo de Dança).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes do Monge, do Mago, do
 * Cryomante, do Runomante e do Druida):
 *   node --test --loader /tmp/alias-loader.mjs scripts/dancarino.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as dancarinoModule from "../src/lib/passives/class-rules-c.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classDancarinoOnHit,
  classDancarinoOnMove,
  classDancarinoResetTurn,
  classDancarinoDancaActive,
  classDancarinoAgiBonus,
  classDancarinoBlocksAgiEffect,
  classDancarinoChain,
} = dancarinoModule;

function dancarinoChar() {
  return {
    id: "dan-1",
    name: "Dançarino",
    raceId: "humano",
    classId: "dancarino-de-laminas",
    affinityId: "vento",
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

function movEntry(state) {
  return state.entries.find((e) => e.id === "class:danca:movimento");
}

function dancaEntry(state) {
  return state.entries.find((e) => e.id === "class:danca:hit");
}

function activateDanca(state, ch) {
  classDancarinoOnHit(state, ch, "alvo-a", "physical");
  classDancarinoOnHit(state, ch, "alvo-b", "physical");
  classDancarinoOnHit(state, ch, "alvo-c", "physical");
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Dançarino — Passo de Dança: mover marca a flag (função real)", () => {
  it("não-Dançarino não marca nada", () => {
    const state = { entries: [] };
    const guerreiro = { ...dancarinoChar(), classId: "guerreiro" };
    assert.deepEqual(classDancarinoOnMove(state, guerreiro), {});
    assert.equal(movEntry(state), undefined);
  });

  it("Dançarino que se move → moved=true e nota", () => {
    const state = { entries: [] };
    const r = classDancarinoOnMove(state, dancarinoChar());
    assert.equal(movEntry(state)?.meta?.moved, true);
    assert.ok(String(r.note ?? "").includes("Passo de Dança"));
  });

  it("reset de turno limpa moved e chained", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    classDancarinoChain(state, ch);
    assert.equal(movEntry(state)?.meta?.chained, true);
    classDancarinoResetTurn(state, ch);
    assert.equal(movEntry(state)?.meta?.moved, false);
    assert.equal(movEntry(state)?.meta?.chained, false);
  });

  it("reset de turno em não-Dançarino não faz nada", () => {
    const state = { entries: [] };
    const guerreiro = { ...dancarinoChar(), classId: "guerreiro" };
    classDancarinoResetTurn(state, guerreiro);
    assert.deepEqual(state.entries, []);
  });
});

describe("Dançarino — +2 AGI por ataque após mover (função real)", () => {
  it("sem mover → 0; após mover → +2", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    assert.equal(classDancarinoAgiBonus(state, ch), 0);
    classDancarinoOnMove(state, ch);
    assert.equal(classDancarinoAgiBonus(state, ch), 2);
  });

  it("não acumula por ataque: o bônus é fixo (+2), não +2/+4/+6", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    classDancarinoChain(state, ch);
    assert.equal(classDancarinoAgiBonus(state, ch), 2);
  });

  it("Dança ativa sozinha → +2; movido + Dança → +4", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    activateDanca(state, ch);
    assert.equal(classDancarinoDancaActive(state, ch), true);
    assert.equal(classDancarinoAgiBonus(state, ch), 2);
    classDancarinoOnMove(state, ch);
    assert.equal(classDancarinoAgiBonus(state, ch), 4);
  });

  it("não-Dançarino → 0 mesmo com entrada alheia", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    activateDanca(state, ch);
    const guerreiro = { ...dancarinoChar(), classId: "guerreiro" };
    assert.equal(classDancarinoAgiBonus(state, guerreiro), 0);
    assert.equal(classDancarinoDancaActive(state, guerreiro), false);
  });

  it("após o reset de turno o bônus some", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    assert.equal(classDancarinoAgiBonus(state, ch), 2);
    classDancarinoResetTurn(state, ch);
    assert.equal(classDancarinoAgiBonus(state, ch), 0);
  });
});

describe("Dançarino — imunidade a efeitos que reduzem AGI (função real)", () => {
  it("sem Dança, nada é bloqueado", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    for (const eff of ["slow", "cold", "resfriado", "burn", "weakness"]) {
      assert.equal(classDancarinoBlocksAgiEffect(state, ch, eff), false);
    }
  });

  it("com Dança ativa, slow/cold/resfriado são bloqueados", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    activateDanca(state, ch);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "slow"), true);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "cold"), true);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "resfriado"), true);
  });

  it("com Dança ativa, outros debuffs NÃO são bloqueados (só os de AGI)", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    activateDanca(state, ch);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "burn"), false);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "weakness"), false);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "blind"), false);
    assert.equal(classDancarinoBlocksAgiEffect(state, ch, "poison"), false);
  });

  it("não-Dançarino com Dança alheia não bloqueia nada", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    activateDanca(state, ch);
    const guerreiro = { ...dancarinoChar(), classId: "guerreiro" };
    assert.equal(classDancarinoBlocksAgiEffect(state, guerreiro, "slow"), false);
  });
});

describe("Dançarino — encadeamento (função real)", () => {
  it("sem mover → sem encadeamento", () => {
    const state = { entries: [] };
    assert.deepEqual(classDancarinoChain(state, dancarinoChar()), {});
  });

  it("após mover → nota 1x por turno; 2ª chamada não repete", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    const r1 = classDancarinoChain(state, ch);
    assert.ok(String(r1.note ?? "").includes("encadeamento"));
    assert.equal(movEntry(state)?.meta?.chained, true);
    assert.deepEqual(classDancarinoChain(state, ch), {});
  });

  it("após o reset de turno o encadeamento pode anunciar de novo", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    classDancarinoChain(state, ch);
    classDancarinoResetTurn(state, ch);
    classDancarinoOnMove(state, ch);
    assert.ok(String(classDancarinoChain(state, ch).note ?? "").includes("encadeamento"));
  });

  it("não-Dançarino não encadeia", () => {
    const state = { entries: [] };
    const guerreiro = { ...dancarinoChar(), classId: "guerreiro" };
    assert.deepEqual(classDancarinoChain(state, guerreiro), {});
  });
});

describe("Dançarino — Dança da Morte continua funcionando (função real)", () => {
  it("3 alvos diferentes no mesmo turno → Dança ativa (2 turnos, +30% físico)", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    const r1 = classDancarinoOnHit(state, ch, "a", "physical");
    assert.equal(r1.mult, 1);
    const r2 = classDancarinoOnHit(state, ch, "b", "physical");
    assert.equal(r2.mult, 1);
    const r3 = classDancarinoOnHit(state, ch, "c", "physical");
    assert.equal(r3.mult, 1.3);
    assert.equal(dancaEntry(state)?.active, true);
    assert.equal(dancaEntry(state)?.turnsRemaining, 2);
    assert.equal(dancaEntry(state)?.meta?.danca, true);
  });

  it("mesmo alvo 3x não ativa (precisa de 3 diferentes)", () => {
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnHit(state, ch, "a", "physical");
    classDancarinoOnHit(state, ch, "a", "physical");
    const r = classDancarinoOnHit(state, ch, "a", "physical");
    assert.equal(r.mult, 1);
    assert.equal(dancaEntry(state)?.active, false);
  });
});

describe("Dançarino — Passo de Dança e encadeamento no PvP (resolveAttack, código real)", () => {
  it("mover e atacar → nota 'Classe: AGI +2' e linha de encadeamento no log visível", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    const r = resolveAttack({
      attacker: ch,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.join(" ").includes("Classe: AGI +2"));
    assert.ok(r.log.map((l) => l.text).join("\n").includes("encadeamento"));
  });

  it("atacar sem mover → sem +2 AGI e sem encadeamento", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const r = resolveAttack({
      attacker: dancarinoChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.join(" ").includes("Classe: AGI +2"));
    assert.ok(!r.log.map((l) => l.text).join("\n").includes("encadeamento"));
  });

  it("2º golpe no mesmo turno após mover → ainda +2 AGI, sem repetir a linha de encadeamento", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    const base = {
      attacker: ch,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    };
    const r1 = resolveAttack(base);
    assert.equal(r1.hit, true);
    const r2 = resolveAttack({ ...base, passiveState: r1.passiveState });
    assert.equal(r2.hit, true);
    assert.ok(r2.notes.join(" ").includes("Classe: AGI +2"));
    assert.ok(!r2.log.map((l) => l.text).join("\n").includes("encadeamento"));
  });

  it("erro após mover não encadeia (só acerto encadeia)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    const r = resolveAttack({
      attacker: ch,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.ok(!r.log.map((l) => l.text).join("\n").includes("encadeamento"));
  });

  it("Dança ativa no PvP → +2 AGI da Dança na nota (sem mover)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const ch = dancarinoChar();
    activateDanca(state, ch);
    const r = resolveAttack({
      attacker: ch,
      defender: targetChar("tgt-9"),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.join(" ").includes("Classe: AGI +2"));
    assert.ok(r.notes.join(" ").includes("Dança ativa +30%"));
  });
});

describe("Dançarino — Passo de Dança, Dança e encadeamento no PvE (resolveEnemyAttack, código real)", () => {
  it("mover e atacar → nota 'Dança: AGI +2' e linha de encadeamento no log visível", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const ch = dancarinoChar();
    classDancarinoOnMove(state, ch);
    const r = resolveEnemyAttack({
      attacker: ch,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.join(" ").includes("Dança: AGI +2"));
    assert.ok(r.log.map((l) => l.text).join("\n").includes("encadeamento"));
  });

  it("atacar sem mover no PvE → sem +2 AGI e sem encadeamento", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const r = resolveEnemyAttack({
      attacker: dancarinoChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.join(" ").includes("Dança: AGI +2"));
    assert.ok(!r.log.map((l) => l.text).join("\n").includes("encadeamento"));
  });

  it("3 alvos diferentes no PvE → Dança ativa com +30% no 3º golpe", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const ch = dancarinoChar();
    const base = {
      attacker: ch,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    };
    const r1 = resolveEnemyAttack({ ...base, defender: enemyTarget("gob-1") });
    assert.equal(r1.hit, true);
    const r2 = resolveEnemyAttack({ ...base, defender: enemyTarget("gob-2"), passiveState: r1.passiveState });
    assert.equal(r2.hit, true);
    assert.equal(r2.damage, r1.damage);
    const r3 = resolveEnemyAttack({ ...base, defender: enemyTarget("gob-3"), passiveState: r2.passiveState });
    assert.equal(r3.hit, true);
    assert.equal(r3.damage, Math.round(r1.damage * 1.3));
    assert.ok(r3.notes.join(" ").includes("Dança da Morte 2 turnos +30%"));
    assert.equal(dancaEntry(r3.passiveState)?.active, true);
  });

  it("inimigo atacante no PvE não ganha nada do Dançarino", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const r = resolveEnemyAttack({
      attacker: enemyTarget(),
      defender: dancarinoChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.join(" ").includes("Dança: AGI"));
    assert.ok(!r.log.map((l) => l.text).join("\n").includes("encadeamento"));
    assert.equal(dancaEntry(r.passiveState), undefined);
    assert.equal(movEntry(r.passiveState), undefined);
  });
});
