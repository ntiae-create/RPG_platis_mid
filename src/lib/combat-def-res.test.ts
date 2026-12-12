/**
 * Testes do confronto de acerto DEF×ATK / RES×ATK MGC (decisão do
 * Jota, 12/12/2026): ataque físico é D20 + ATK do atacante contra
 * D20 + DEF do defensor; ataque mágico é D20 + ATK MGC contra
 * D20 + RES. DEF/RES não reduzem o dano — são a defesa no confronto
 * (antes só entravam no desempate de D20 igual). Total empatado cai
 * no desempate por atributos; crítico (15–19 ×2, 20 ×3) continua na
 * rolagem pura e só vale se acertar.
 *
 * Cobre PvP (resolveAttack), PvE (resolveEnemyAttack), contra-ataque
 * (resolveCounter, que usa os mesmos resolvedores) e os dois
 * caminhos de World Boss na loja (player→Boss e Boss→player).
 *
 * Roda com `node --experimental-strip-types --test` + loader de alias
 * (mesmo padrão dos outros testes da loja).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAttack, resolveEnemyAttack } from "./combat.ts";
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

// ---------------------------------------------------------------- PvP

test("PvP físico: DEF decide — rolagem menor acerta contra DEF baixa e erra contra DEF alta", () => {
  const attacker = charWith("Atacante", { atk: 10 });
  const lowDef = charWith("DefBaixa", { def: 5 });
  const highDef = charWith("DefAlta", { def: 20 });

  // D20 10 + ATK 10 = 20 contra D20 12 + DEF 5 = 17 → acerta
  // (na rolagem pura, 10 contra 12 errava).
  const hit = resolveAttack({
    attacker, defender: lowDef, kind: "physical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(hit.hit, true);
  assert.ok(hit.damage > 0);
  assert.match(hit.log[0].text, /D20 = 10 \+ ATK 10 = 20/);
  assert.match(hit.log[0].text, /D20 = 12 \+ DEF 5 = 17/);

  // Mesmas rolagens contra DEF 20: 20 contra 32 → erra.
  const miss = resolveAttack({
    attacker, defender: highDef, kind: "physical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(miss.hit, false);
  assert.equal(miss.damage, 0);
});

test("PvP físico: RES não protege — só a DEF entra no confronto", () => {
  const attacker = charWith("Atacante", { atk: 10 });
  const defender = charWith("ResAlta", { def: 5, res: 50 });
  const res = resolveAttack({
    attacker, defender, kind: "physical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(res.hit, true, "RES 50 não deveria barrar ataque físico");
});

test("PvP mágico: RES decide — DEF alta não protege contra ATK MGC", () => {
  const attacker = charWith("Mago", { atkMgc: 10 });
  const highRes = charWith("ResAlta", { res: 20, def: 0 });
  const lowRes = charWith("ResBaixa", { res: 5, def: 50 });

  // D20 10 + ATK MGC 10 = 20 contra D20 12 + RES 20 = 32 → erra.
  const miss = resolveAttack({
    attacker, defender: highRes, kind: "magical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(miss.hit, false);
  assert.match(miss.log[0].text, /ATK MGC 10 = 20/);
  assert.match(miss.log[0].text, /RES 20 = 32/);

  // DEF 50 não entra: 20 contra D20 12 + RES 5 = 17 → acerta.
  const hit = resolveAttack({
    attacker, defender: lowRes, kind: "magical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(hit.hit, true, "DEF 50 não deveria barrar ataque mágico");
});

test("PvP: total empatado cai no desempate por atributos", () => {
  // ATK 12 contra DEF 10, rolagens 8 e 10: totais 20 × 20, desempate
  // físico (ATK > DEF) favorece o atacante.
  const attacker = charWith("Atacante", { atk: 12 });
  const defender = charWith("Defensor", { def: 10 });
  const res = resolveAttack({
    attacker, defender, kind: "physical", attackerRoll: 8, defenderRoll: 10,
  });
  assert.equal(res.hit, true);
  assert.ok(res.notes.some((n) => n.includes("Empate resolvido")));

  // ATK 10 contra DEF 12, rolagens 10 e 8: totais 20 × 20, desempate
  // favorece o defensor.
  const weak = charWith("Fraco", { atk: 10 });
  const tough = charWith("Duro", { def: 12 });
  const res2 = resolveAttack({
    attacker: weak, defender: tough, kind: "physical", attackerRoll: 10, defenderRoll: 8,
  });
  assert.equal(res2.hit, false);
});

test("PvP: crítico continua na rolagem pura e só vale se acertar", () => {
  const attacker = charWith("Atacante", { atk: 10 });
  const lowDef = charWith("DefBaixa", { def: 5 });
  // Rolagem 15 (faixa de crítico ×2) acertando: critMult 2.
  const crit = resolveAttack({
    attacker, defender: lowDef, kind: "physical", attackerRoll: 15, defenderRoll: 10,
  });
  assert.equal(crit.hit, true);
  assert.equal(crit.critMult, 2);

  // Rolagem 20 contra DEF 50: total 30 contra 60 → erra, sem crítico.
  const wall = charWith("Muralha", { def: 50 });
  const miss = resolveAttack({
    attacker, defender: wall, kind: "physical", attackerRoll: 20, defenderRoll: 10,
  });
  assert.equal(miss.hit, false);
  assert.equal(miss.critMult, 1);
  assert.equal(miss.damage, 0);
});

// ---------------------------------------------------------------- PvE

test("PvE: inimigo ataca personagem — DEF do personagem entra no confronto", () => {
  const enemy = enemyWith("Eco Oco", { atk: 10 });
  const lowDef = charWith("DefBaixa", { def: 5 });
  const highDef = charWith("DefAlta", { def: 20 });

  const hit = resolveEnemyAttack({
    attacker: enemy, defender: lowDef, kind: "physical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(hit.hit, true, "20 contra 17 deveria acertar");

  const miss = resolveEnemyAttack({
    attacker: enemy, defender: highDef, kind: "physical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(miss.hit, false, "20 contra 32 deveria errar");
});

test("PvE: personagem mágico contra inimigo — RES do inimigo entra no confronto", () => {
  const mage = charWith("Mago", { atkMgc: 10 });
  const highRes = enemyWith("Resistente", { res: 20, def: 0 });
  const lowRes = enemyWith("Frágil", { res: 5, def: 50 });

  const miss = resolveEnemyAttack({
    attacker: mage, defender: highRes, kind: "magical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(miss.hit, false);

  const hit = resolveEnemyAttack({
    attacker: mage, defender: lowRes, kind: "magical", attackerRoll: 10, defenderRoll: 12,
  });
  assert.equal(hit.hit, true, "DEF 50 do inimigo não deveria barrar magia");
});

test("PvE: crítico ×3 no 20 acertando; 20 errando contra DEF alta não critica", () => {
  const enemy = enemyWith("Eco Oco", { atk: 10 });
  const lowDef = charWith("DefBaixa", { def: 5 });
  const crit = resolveEnemyAttack({
    attacker: enemy, defender: lowDef, kind: "physical", attackerRoll: 20, defenderRoll: 10,
  });
  assert.equal(crit.hit, true);
  assert.equal(crit.critMult, 3);

  const wall = charWith("Muralha", { def: 50 });
  const miss = resolveEnemyAttack({
    attacker: enemy, defender: wall, kind: "physical", attackerRoll: 20, defenderRoll: 10,
  });
  assert.equal(miss.hit, false);
  assert.equal(miss.critMult, 1);
});

// ---------------------------------------------------------- contra-ataque

test("contra-ataque segue o mesmo pareamento (ATK contra DEF)", () => {
  // Dado determinístico: rolagem do contra-atacante 10, do alvo 12,
  // dado de dano em seguida. ATK 10 contra DEF 5: 20 × 17 acerta;
  // contra DEF 30: 20 × 42 erra.
  const queue: number[] = [];
  const realRandom = Math.random;
  Math.random = () => (queue.length ? queue.shift()! : 0.5);
  try {
    for (const [def, shouldHit] of [[5, true], [30, false]] as const) {
      api().resetAll();
      api().setRole("mestre");
      const counter = charWith("Contra", { atk: 10, hp: 100 });
      const original = charWith("Original", { def, hp: 100 });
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
      // D20 10 → r em [0.45, 0.5); D20 12 → r em [0.55, 0.6); dano: 0.5.
      queue.push(0.45, 0.55, 0.5);
      api().resolveCounter("attack");
      const hpAfter = api().characters[original.id].current.hp;
      if (shouldHit) {
        assert.ok(hpAfter < hpBefore, `DEF ${def}: contra-ataque deveria acertar`);
      } else {
        assert.equal(hpAfter, hpBefore, `DEF ${def}: contra-ataque deveria errar`);
      }
    }
  } finally {
    Math.random = realRandom;
  }
});

// ------------------------------------------------------------- World Boss

const bossDice = [0.5, 0.51, 0.52, 0.53, 0.54];
let bossDi = 0;
let bossQueue: number[] | null = null;

function freshBoss(): void {
  bossDi = 0;
  bossQueue = null;
  api().resetAll();
  api().setRole("mestre");
}

function addBossChar(name: string, allocated: Partial<Stats>): string {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId: "guerreiro", affinityId: "luz",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 50, hp: 300, ...allocated },
    skills: [],
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function enterBossFight(id: string): void {
  const boss = api().entities.find((e) => e.id === "boss-fenrir");
  assert.ok(boss, "entidade do Fenrir deveria existir");
  api().openContinent(boss.continentId);
  api().patchCharacter(id, {
    position: { continentId: boss.continentId, layer: 1, x: boss.x - 11, y: boss.y },
  });
  usePlatis.setState({ selfId: id });
  api().moveSelf(1, 0);
  const s = api();
  assert.equal(s.combatActive && s.combatMode === "world-boss", true, "deveria entrar na Boss fight");
}

test("World Boss: player→Boss confronta ATK contra DEF do Boss (Fenrir DEF 7)", () => {
  const realRandom = Math.random;
  Math.random = () => {
    if (bossQueue && bossQueue.length) return bossQueue.shift()!;
    return bossDice[bossDi++ % bossDice.length];
  };
  try {
    // ATK final 28 (8 + 20): rolagem 5 + 28 = 33 contra rolagem 15
    // + DEF 7 = 22 → acerta (na rolagem pura, 5 contra 15 errava).
    freshBoss();
    const strong = addBossChar("Forte", { atk: 20 });
    enterBossFight(strong);
    const bossHpBefore = api().worldBossCombat!.current.hp;
    bossQueue = [0.2, 0.7, 0.5]; // D20 5, D20 15, dano
    api().worldBossAttack(strong);
    assert.ok(
      api().worldBossCombat!.current.hp < bossHpBefore,
      "ATK alto deveria acertar mesmo com rolagem menor",
    );
    assert.ok(
      api().combatLog.some((e) => e.text.includes("+ DEF 7 = 22")),
      "log deveria mostrar o confronto com a DEF do Boss",
    );

    // ATK final 1 (8 − 7): rolagem 12 + 1 = 13 contra rolagem 10
    // + DEF 7 = 17 → erra (na rolagem pura, 12 contra 10 acertava).
    freshBoss();
    const weak = addBossChar("Fraco", { atk: -7 });
    enterBossFight(weak);
    const bossHp2 = api().worldBossCombat!.current.hp;
    bossQueue = [0.55, 0.45, 0.5]; // D20 12, D20 10, dano
    api().worldBossAttack(weak);
    assert.equal(
      api().worldBossCombat!.current.hp,
      bossHp2,
      "ATK baixo deveria errar contra a DEF do Boss",
    );
  } finally {
    Math.random = realRandom;
  }
});

test("World Boss: Boss→player confronta ATK contra DEF e DEF não reduz mais o dano", () => {
  const realRandom = Math.random;
  Math.random = () => {
    if (bossQueue && bossQueue.length) return bossQueue.shift()!;
    return bossDice[bossDi++ % bossDice.length];
  };
  try {
    // Fenrir ATK 17. Player com DEF final 41 (11 + 30): rolagem do
    // Boss 15 + 17 = 32 contra rolagem 5 + 41 = 46 → erra (na
    // rolagem pura acertava, ainda por cima crítico ×2).
    freshBoss();
    const tank = addBossChar("Tanque", { def: 30 });
    enterBossFight(tank);
    let combat = api().worldBossCombat!;
    usePlatis.setState({
      worldBossCombat: {
        ...combat,
        turnIndex: combat.turnOrder.indexOf("world-boss"),
      },
    });
    const hpBefore = api().characters[tank].current.hp;
    bossQueue = [0.7, 0.2, 0.5]; // D20 15, D20 5, dano
    api().worldBossMasterAction(null, tank);
    assert.equal(
      api().characters[tank].current.hp,
      hpBefore,
      "DEF alta deveria fazer o Boss errar",
    );
    assert.ok(
      api().combatLog.some((e) => e.text.includes("+ DEF 41 = 46")),
      "log deveria mostrar o confronto com a DEF do player",
    );

    // Player com DEF final 11: rolagem do Boss 10 + 17 = 27 contra
    // rolagem 12 + 11 = 23 → acerta (na rolagem pura errava) e o
    // dano é o dado cheio D17 = 9, sem subtrair metade da DEF
    // (antes seria 9 − 5 = 4).
    freshBoss();
    const normal = addBossChar("Normal", {});
    enterBossFight(normal);
    combat = api().worldBossCombat!;
    usePlatis.setState({
      worldBossCombat: {
        ...combat,
        turnIndex: combat.turnOrder.indexOf("world-boss"),
      },
    });
    const hp2 = api().characters[normal].current.hp;
    bossQueue = [0.45, 0.55, 0.5]; // D20 10, D20 12, D17 = 9
    api().worldBossMasterAction(null, normal);
    assert.equal(
      api().characters[normal].current.hp,
      hp2 - 9,
      "dano deveria ser o dado cheio, sem redução da DEF",
    );
  } finally {
    Math.random = realRandom;
  }
});
