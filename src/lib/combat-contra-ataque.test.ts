/**
 * Testes da regra de contra-ataque (decisão do Jota, 12/12/2026):
 * o contra-ataque só abre quando o defensor rola acima de 13 no D20
 * (14–20) E o atacante rola abaixo de 8 (1–7) no confronto daquele
 * ataque — as duas condições, sobre as rolagens puras. Antes era
 * defensor ≥17 vencendo a rolagem do atacante.
 *
 * Cobre as fronteiras (13/14 do defensor, 7/8 do atacante) em PvP
 * (resolveAttack) e PvE (resolveEnemyAttack), o caso de borda em que
 * o ataque acerta pelo total com atributo e mesmo assim abre o
 * contra-ataque, o log com as duas rolagens e a resolução na loja
 * (resolveCounter — que critica como qualquer ataque; o log antigo
 * afirmava "sem crítico" e foi corrigido).
 *
 * Roda com `node --experimental-strip-types --loader
 * /tmp/alias-loader.mjs --test` (mesmo padrão dos outros testes).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  counterAttackAvailable,
  resolveAttack,
  resolveEnemyAttack,
} from "./combat.ts";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, CombatEnemy, Stats } from "../data/types.ts";

const api = () => usePlatis.getState();

/** Personagem humano/guerreiro com atributos finais exatos via allocated. */
function charWith(name: string, target: Partial<Stats>): Character {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId: "guerreiro", affinityId: "fogo",
  });
  const base = finalStats(ch);
  const allocated = { ...ch.allocated };
  for (const k of Object.keys(target) as (keyof Stats)[]) {
    allocated[k] = (allocated[k] ?? 0) + (target[k]! - base[k]);
  }
  const out = { ...ch, allocated, skills: [] };
  const fin = finalStats(out);
  for (const k of Object.keys(target) as (keyof Stats)[]) {
    assert.equal(fin[k], target[k], `${name}.${k} deveria ser ${target[k]}`);
  }
  return out;
}

function enemyWith(name: string, stats: Partial<Stats>): CombatEnemy {
  const full: Stats = {
    hp: 200, mp: 0, est: 50, san: 50, atk: 10, atkMgc: 10, def: 10, res: 10, agi: 10, int: 10,
    ...stats,
  };
  return {
    id: `enemy-${name}`,
    name,
    kind: "monster",
    level: 1,
    stats: full,
    current: { hp: full.hp, mp: full.mp, est: full.est, san: full.san },
    skills: [],
  } as CombatEnemy;
}

// ------------------------------------------------------------- fronteiras

test("regra pura: defensor > 13 E atacante < 8, as duas condições", () => {
  // Fronteira do defensor (atacante sempre < 8).
  assert.equal(counterAttackAvailable(7, 13), false, "defensor 13 não abre");
  assert.equal(counterAttackAvailable(7, 14), true, "defensor 14 abre");
  // Fronteira do atacante (defensor sempre > 13).
  assert.equal(counterAttackAvailable(8, 14), false, "atacante 8 não abre");
  assert.equal(counterAttackAvailable(7, 14), true, "atacante 7 abre");
  // Só uma condição cumprida não abre — inclusive o caso que a regra
  // antiga (defensor ≥17 vencendo a rolagem) abriria.
  assert.equal(counterAttackAvailable(8, 20), false, "defensor 20 com atacante 8 não abre");
  assert.equal(counterAttackAvailable(1, 13), false, "atacante 1 com defensor 13 não abre");
  assert.equal(counterAttackAvailable(1, 20), true);
  assert.equal(counterAttackAvailable(20, 20), false);
});

// ------------------------------------------------------------------- PvP

test("PvP: fronteiras 13/14 e 7/8 no resolveAttack, com log das rolagens", () => {
  const attacker = charWith("Atacante", { atk: 10 });
  const defender = charWith("Defensor", { def: 5 });

  const cases: Array<[number, number, boolean]> = [
    // [attackerRoll, defenderRoll, counterAvailable]
    [7, 13, false],
    [7, 14, true],
    [8, 14, false],
    [8, 20, false], // regra antiga abriria; a nova, não
    [1, 14, true],
  ];
  for (const [attackerRoll, defenderRoll, expected] of cases) {
    const res = resolveAttack({
      attacker, defender, kind: "physical", attackerRoll, defenderRoll,
    });
    assert.equal(
      res.counterAvailable, expected,
      `atacante ${attackerRoll} × defensor ${defenderRoll} deveria ser ${expected}`,
    );
    const counterLog = res.log.find((entry) => entry.kind === "counter");
    if (expected) {
      assert.ok(counterLog, "log deveria anunciar o contra-ataque");
      assert.match(counterLog!.text, new RegExp(`defensor tirou ${defenderRoll} \\(> 13\\)`));
      assert.match(counterLog!.text, new RegExp(`atacante tirou ${attackerRoll} \\(< 8\\)`));
      assert.doesNotMatch(counterLog!.text, /sem crítico/);
    } else {
      assert.equal(counterLog, undefined, "sem contra-ataque, sem anúncio no log");
    }
  }
});

test("PvP: ataque acerta pelo total e mesmo assim abre o contra-ataque (literal)", () => {
  // Atacante rolou 7 (< 8) mas ATK 30 leva o total a 37, contra
  // defensor 14 (> 13) + DEF 5 = 19: acerta — e o contra-ataque abre
  // do mesmo jeito, porque a regra lê só as rolagens puras.
  const attacker = charWith("Brutamontes", { atk: 30 });
  const defender = charWith("Defensor", { def: 5 });
  const res = resolveAttack({
    attacker, defender, kind: "physical", attackerRoll: 7, defenderRoll: 14,
  });
  assert.equal(res.hit, true);
  assert.ok(res.damage > 0);
  assert.equal(res.counterAvailable, true);
});

// ------------------------------------------------------------------- PvE

test("PvE: inimigo ataca personagem — mesmas fronteiras, log anuncia", () => {
  const enemy = enemyWith("Eco Oco", { atk: 10 });
  const defender = charWith("Defensor", { def: 5 });

  const cases: Array<[number, number, boolean]> = [
    [7, 13, false],
    [7, 14, true],
    [8, 14, false],
    [8, 20, false],
  ];
  for (const [attackerRoll, defenderRoll, expected] of cases) {
    const res = resolveEnemyAttack({
      attacker: enemy, defender, kind: "physical", attackerRoll, defenderRoll,
    });
    assert.equal(
      res.counterAvailable, expected,
      `inimigo ${attackerRoll} × defensor ${defenderRoll} deveria ser ${expected}`,
    );
    const counterLog = res.log.find((entry) => entry.kind === "counter");
    if (expected) {
      assert.ok(counterLog, "log deveria anunciar o contra-ataque do personagem");
      assert.match(counterLog!.text, /pode contra-atacar/);
      assert.doesNotMatch(counterLog!.text, /sem crítico/);
    } else {
      assert.equal(counterLog, undefined);
    }
  }
});

test("PvE: personagem ataca inimigo — flag segue a regra, sem anúncio de contra-ataque", () => {
  // Quem contra-ataca na loja é personagem (resolveCounter); defensor
  // inimigo mantém a flag como antes, mas o log não anuncia um
  // contra-ataque que não se resolve.
  const attacker = charWith("Atacante", { atk: 10 });
  const enemy = enemyWith("Eco Oco", { def: 5 });
  const res = resolveEnemyAttack({
    attacker, defender: enemy, kind: "physical", attackerRoll: 7, defenderRoll: 14,
  });
  assert.equal(res.counterAvailable, true);
  assert.equal(res.log.find((entry) => entry.kind === "counter"), undefined);
});

// ------------------------------------------------------------- resolução

test("loja: resolveCounter resolve o contra-ataque e o log não afirma 'sem crítico'", () => {
  // Dado determinístico: contra-atacante rola 15 (faixa de crítico
  // ×2), alvo rola 10, dado de dano em seguida. O contra-ataque
  // critica como qualquer ataque — comportamento mantido, log
  // corrigido para não dizer o contrário.
  const queue: number[] = [];
  const realRandom = Math.random;
  Math.random = () => (queue.length ? queue.shift()! : 0.5);
  try {
    api().resetAll();
    api().setRole("mestre");
    const counter = charWith("Contra", { atk: 10, hp: 100 });
    const original = charWith("Original", { def: 5, hp: 100 });
    api().addCharacter(counter);
    api().addCharacter(original);
    for (const id of [counter.id, original.id]) {
      const t = api().characters[id];
      api().patchCharacter(id, {
        current: { ...t.current, hp: finalStats(t).hp, est: finalStats(t).est },
      });
    }
    const hpBefore = api().characters[original.id].current.hp;
    usePlatis.setState({
      pendingCounter: { defenderId: counter.id, attackerId: original.id },
    });
    // D20 15 → r em [0.70, 0.75); D20 10 → r em [0.45, 0.5); dano: 0.5.
    queue.push(0.7, 0.45, 0.5);
    api().resolveCounter("attack");

    const hpAfter = api().characters[original.id].current.hp;
    assert.ok(hpAfter < hpBefore, "contra-ataque deveria acertar e causar dano");
    assert.equal(api().pendingCounter, null);
    const texts = api().combatLog.map((entry) => entry.text);
    assert.ok(texts.some((text) => /contra-ataca \(−3 EST\)\./.test(text)));
    assert.ok(!texts.some((text) => text.includes("sem crítico")));
    assert.ok(
      api().combatLog.some((entry) => entry.kind === "crit"),
      "rolagem 15 acertando critica também no contra-ataque",
    );
  } finally {
    Math.random = realRandom;
  }
});
