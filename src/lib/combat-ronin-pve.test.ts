/**
 * Regressão (12/12/2026): a Postura de Espera do Ronin armava no
 * início do turno, mas só consumia no PvP (resolveAttack); no PvE
 * (resolveEnemyAttack) ela nunca disparava contra inimigos. O
 * conserto liga o mesmo consumo nos dois resolvers, sem mudar a
 * regra da passiva nem a Vingança dos 47.
 *
 * Roda com `node --experimental-strip-types --loader
 * /tmp/alias-loader.mjs --test` (mesmo padrão dos outros testes).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAttack, resolveEnemyAttack } from "./combat.ts";
import { classRoninOnTurnStart } from "./passives/index.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, CombatEnemy, Stats } from "../data/types.ts";

function roninWithAtk(atk: number): Character {
  const ch = createCharacter({
    name: "Ronin", gender: "masculino", raceId: "humano", classId: "ronin", affinityId: "fisico",
  });
  const base = finalStats(ch);
  const out = {
    ...ch,
    allocated: { ...ch.allocated, atk: (ch.allocated.atk ?? 0) + (atk - base.atk) },
    skills: [],
  };
  assert.equal(finalStats(out).atk, atk);
  return out;
}

function enemy(hp: number, currentHp = hp): CombatEnemy {
  const stats: Stats = {
    hp, mp: 0, est: 50, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0,
  };
  return {
    id: "enemy-ronin-pve",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: currentHp, mp: 0, est: 50, san: 50 },
    skills: [],
  } as CombatEnemy;
}

function withFixedRandom<T>(fn: () => T): T {
  const realRandom = Math.random;
  Math.random = () => 0.5;
  try {
    return fn();
  } finally {
    Math.random = realRandom;
  }
}

test("PvE: Postura de Espera dispara contra inimigo (+50%) e consome", () => {
  withFixedRandom(() => {
    const ronin = roninWithAtk(20);
    const target = enemy(200);

    const semPostura = resolveEnemyAttack({
      attacker: ronin, defender: target, kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });

    const state = { entries: [] as never[] };
    assert.match(classRoninOnTurnStart(state as never, ronin, false) ?? "", /Postura de Espera/);
    const comPostura = resolveEnemyAttack({
      attacker: ronin, defender: target, kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state as never,
    });

    assert.equal(comPostura.hit, true);
    assert.equal(comPostura.damage, Math.round(semPostura.damage * 1.5));
    assert.ok(comPostura.notes.some((n) => n.includes("Ronin +50%")));
    assert.ok(comPostura.log.some((l) => l.text.includes("Ronin +50%")));

    const segundoGolpe = resolveEnemyAttack({
      attacker: ronin, defender: target, kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state as never,
    });
    assert.equal(segundoGolpe.damage, semPostura.damage, "Postura consumida no primeiro acerto");
    assert.ok(!segundoGolpe.notes.some((n) => n.includes("Ronin +50%")));
  });
});

test("PvE: alvo a ≤30% de HP recebe a nota de crítico garantido da Postura", () => {
  withFixedRandom(() => {
    const ronin = roninWithAtk(20);
    const state = { entries: [] as never[] };
    classRoninOnTurnStart(state as never, ronin, false);
    const res = resolveEnemyAttack({
      attacker: ronin, defender: enemy(200, 60), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state as never,
    });
    assert.equal(res.hit, true);
    assert.ok(
      res.notes.some((n) => /cr[ií]tico/i.test(n)),
      `nota de crítico garantido deveria aparecer: ${res.notes.join(" · ")}`,
    );
  });
});

test("PvE: erro não consome a Postura; PvP continua disparando", () => {
  withFixedRandom(() => {
    const ronin = roninWithAtk(0);
    const state = { entries: [] as never[] };
    classRoninOnTurnStart(state as never, ronin, false);

    const erro = resolveEnemyAttack({
      attacker: ronin, defender: enemy(200), kind: "physical",
      attackerRoll: 3, defenderRoll: 15, passiveState: state as never,
    });
    assert.equal(erro.hit, false);

    const acerto = resolveEnemyAttack({
      attacker: ronin, defender: enemy(200), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state as never,
    });
    assert.equal(acerto.hit, true);
    assert.ok(acerto.notes.some((n) => n.includes("Ronin +50%")), "Postura sobrevive ao erro");

    const pvpState = { entries: [] as never[] };
    classRoninOnTurnStart(pvpState as never, ronin, false);
    const rival = createCharacter({
      name: "Rival", gender: "masculino", raceId: "humano", classId: "guerreiro", affinityId: "fogo",
    });
    const pvp = resolveAttack({
      attacker: ronin, defender: rival, kind: "physical",
      attackerRoll: 20, defenderRoll: 1, passiveState: pvpState as never,
    });
    assert.equal(pvp.hit, true);
    assert.ok(pvp.notes.some((n) => n.includes("Ronin +50%")), "PvP intacto");
  });
});
