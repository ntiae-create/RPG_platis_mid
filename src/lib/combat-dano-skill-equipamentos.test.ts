/**
 * Testes do dano de skill = máximo + efeito e da auditoria de
 * equipamentos (decisões/perguntas do Jota, 12/12/2026).
 *
 * 1. Dano de skill: "o dano é baseado no tipo de ataque. Se for
 *    físico, ATK, se for mágico ATK MGC. Só que não rola o dado, é o
 *    dano máximo + efeito." Skill ofensiva causa o valor cheio do
 *    atributo (sem dado de dano, sem o +2 antigo), em PvP, PvE e
 *    World Boss. Ataque básico continua rolando o dado. (O crítico
 *    de habilidade ganhou teto 2x depois — ver
 *    combat-critico-habilidade.test.ts.)
 * 2. Equipamentos: "tem que ver se eles realmente aumentam ou se
 *    estão só pra enfeite" — equipar muda o atributo efetivo
 *    (finalStats) e o combate (confronto e dano de skill); desequipar
 *    volta ao valor sem o item.
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/combat-dano-skill-equipamentos.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAttack, resolveEnemyAttack } from "./combat.ts";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, CombatEnemy, InventoryItem, Skill, Stats } from "../data/types.ts";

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
    hp: 500, mp: 0, est: 50, san: 50, atk: 10, atkMgc: 10, def: 0, res: 0, agi: 10, int: 10,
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

function skill(type: Skill["type"]): Skill {
  return {
    id: `skill-${type}`,
    slot: 0,
    name: "Skill de teste",
    affinity: type === "ataque-magico" ? "fogo" : "fisico",
    description: "",
    type,
    cost: { hp: 0, mp: 0, est: 0 },
    target: "unico",
    areaCount: 1,
    areaSquares: 1,
    direction: "cima",
    range: 1,
    duration: 0,
    cooldown: 0,
    status: "approved",
  };
}

// Dado de dano no mínimo: se a skill ainda rolasse o dado, o dano
// seria 1 (ou 2 + 1 na fórmula antiga) — nunca o atributo cheio.
const realRandom = Math.random;
function withMinDie<T>(fn: () => T): T {
  Math.random = () => 0;
  try {
    return fn();
  } finally {
    Math.random = realRandom;
  }
}

// ---------------------------------------------------------- dano de skill

test("PvP: skill física causa o ATK cheio, sem rolagem e sem +2", () => {
  const attacker = charWith("Atacante", { atk: 17 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });
  const res = withMinDie(() =>
    resolveAttack({
      attacker, defender, kind: "physical",
      skill: skill("ataque"), attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(res.hit, true);
  assert.equal(res.damage, 17, "skill física = ATK cheio (17), não 2 + dado");
  assert.ok(
    res.notes.some((n) => /dano máximo/i.test(n) && n.includes("17")),
    `log deveria mostrar a conta nova: ${res.notes.join(" | ")}`,
  );
});

test("PvP: skill mágica causa o ATK MGC cheio, sem rolagem", () => {
  const attacker = charWith("Mago", { atkMgc: 14 });
  const defender = charWith("Defensor", { res: 0, hp: 500 });
  const res = withMinDie(() =>
    resolveAttack({
      attacker, defender, kind: "magical",
      skill: skill("ataque-magico"), attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(res.hit, true);
  assert.equal(res.damage, 14, "skill mágica = ATK MGC cheio (14)");
});

test("PvE: skill física e mágica causam o atributo cheio (igual ao PvP)", () => {
  const attacker = charWith("Atacante", { atk: 17, atkMgc: 14 });
  const enemy = enemyWith("Alvo", { def: 0, res: 0 });

  const phys = withMinDie(() =>
    resolveEnemyAttack({
      attacker, defender: enemy, kind: "physical",
      skill: skill("ataque"), attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(phys.hit, true);
  assert.equal(phys.damage, 17, "PvE skill física = ATK cheio (17), sem +2 e sem dado");

  const mag = withMinDie(() =>
    resolveEnemyAttack({
      attacker, defender: enemy, kind: "magical",
      skill: skill("ataque-magico"), attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(mag.hit, true);
  assert.equal(mag.damage, 14, "PvE skill mágica = ATK MGC cheio (14)");
});

test("ataque básico continua rolando o dado (PvP e PvE)", () => {
  const attacker = charWith("Atacante", { atk: 17 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });
  const enemy = enemyWith("Alvo", { def: 0 });

  const pvp = withMinDie(() =>
    resolveAttack({
      attacker, defender, kind: "physical", attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(pvp.damage, 1, "básico com dado no mínimo = 1, não o ATK cheio");

  const pve = withMinDie(() =>
    resolveEnemyAttack({
      attacker, defender: enemy, kind: "physical", attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(pve.damage, 1, "básico PvE com dado no mínimo = 1");
});

test("crítico de habilidade tem teto 2x: skill ATK 17 com D20 20 = 34", () => {
  // Regra do Jota (12/12/2026), posterior a este arquivo: "O máximo
  // de crítico de habilidades é 2x" — antes era 17 × 3 = 51.
  const attacker = charWith("Atacante", { atk: 17 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });
  const res = withMinDie(() =>
    resolveAttack({
      attacker, defender, kind: "physical",
      skill: skill("ataque"), attackerRoll: 20, defenderRoll: 1,
    }),
  );
  assert.equal(res.hit, true);
  assert.equal(res.critMult, 2);
  assert.equal(res.damage, 34, "17 × 2 (teto de crítico de habilidade)");
});

// ---------------------------------------------------------- equipamentos

const ARMA: InventoryItem = {
  id: "arma-teste",
  name: "Espada de teste",
  slot: "arma",
  desc: "+4 ATK.",
  qty: 1,
  bonus: { atk: 4 },
};
const ARMADURA: InventoryItem = {
  id: "armadura-teste",
  name: "Armadura de teste",
  slot: "armadura",
  desc: "+3 DEF, +2 RES, +10 HP.",
  qty: 1,
  bonus: { def: 3, res: 2, hp: 10 },
};

test("equipamento aumenta o atributo efetivo (finalStats) e desequipar volta", () => {
  const base = charWith("Player", { atk: 10, def: 5, res: 5 });
  const semItem = finalStats(base);

  const equipado: Character = {
    ...base,
    equipment: { arma: ARMA, armadura: ARMADURA },
  };
  const comItem = finalStats(equipado);
  assert.equal(comItem.atk, semItem.atk + 4, "arma +4 ATK entra no total");
  assert.equal(comItem.def, semItem.def + 3, "armadura +3 DEF entra no total");
  assert.equal(comItem.res, semItem.res + 2, "armadura +2 RES entra no total");
  assert.equal(comItem.hp, semItem.hp + 10, "armadura +10 HP entra no total");

  const desequipado: Character = { ...equipado, equipment: {} };
  assert.deepEqual(finalStats(desequipado), semItem, "sem equipamento volta ao base");
});

test("equipar pela loja muda ficha e combate; desequipar desfaz", () => {
  const player = charWith("Player", { atk: 10, def: 5 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });

  api().resetAll();
  api().setRole("jogador");
  api().addCharacter(structuredClone({ ...player, inventory: [ARMA, ARMADURA] }), true);

  const antes = finalStats(api().characters[player.id]);
  api().equipItem(ARMA.id);
  api().equipItem(ARMADURA.id);
  const equipado = api().characters[player.id];
  const depois = finalStats(equipado);
  assert.equal(depois.atk, antes.atk + 4, "equipar pela loja sobe o ATK da ficha");
  assert.equal(depois.def, antes.def + 3, "equipar pela loja sobe a DEF da ficha");

  // No combate, a skill física usa o ATK já com a arma: 10 + 4 = 14.
  const res = withMinDie(() =>
    resolveAttack({
      attacker: equipado, defender, kind: "physical",
      skill: skill("ataque"), attackerRoll: 10, defenderRoll: 1,
    }),
  );
  assert.equal(res.damage, 14, "dano de skill inclui o bônus da arma equipada");

  api().unequipItem("arma");
  api().unequipItem("armadura");
  const voltou = finalStats(api().characters[player.id]);
  assert.equal(voltou.atk, antes.atk, "desequipar tira o bônus de ATK");
  assert.equal(voltou.def, antes.def, "desequipar tira o bônus de DEF");
});
