/**
 * Testes do crítico de habilidade (decisão do Jota, 12/12/2026):
 * "O máximo de crítico de habilidades é 2x. Mas se a habilidade já
 * tiver um crítico ou algo que cause mais dano do que uma vez,
 * então ele não crita."
 *
 * - Skill ofensiva: crítico no máximo ×2 (D20 20 vira ×2, não ×3).
 * - Skill com crítico próprio (ex.: Chamas Críticas do Hilak;
 *   Batata Quente do Carrara, dano = turno ×3) ou multi-hit
 *   (ex.: Jogo do Dedão do Carrara, 3 golpes) não critica.
 * - Ataque básico continua ×2 (15–19) / ×3 (20).
 * - Detecção lê nome/descrição/commandText (não há campo nos dados).
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/combat-critico-habilidade.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAttack, resolveEnemyAttack, skillCritBlock } from "./combat.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { hilakKit } from "../data/character-kits/hilak.ts";
import { carraraKit } from "../data/character-kits/carrara.ts";
import { aylesKit } from "../data/character-kits/ayles.ts";
import { ritaKit } from "../data/character-kits/rita.ts";
import { WORLD_BOSS_DETAILS } from "../data/world.ts";
import type { Character, CombatEnemy, Skill, Stats } from "../data/types.ts";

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

function skill(type: Skill["type"], extra: Partial<Skill> = {}): Skill {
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
    ...extra,
  };
}

const kitSkill = (kit: typeof hilakKit, id: string) =>
  kit.skills.find((s) => s.id === id)!;
const bossSkill = (bossId: string, name: string) =>
  WORLD_BOSS_DETAILS.find((b) => b.id === bossId)!.skills.find((s) => s.name === name)!;

// ---------------------------------------------------------- teto 2x

test("PvP: skill física em D20 20 causa 2x (não 3x)", () => {
  const attacker = charWith("Atacante", { atk: 17 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });
  const res = resolveAttack({
    attacker, defender, kind: "physical",
    skill: skill("ataque"), attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(res.hit, true);
  assert.equal(res.critMult, 2);
  assert.equal(res.damage, 34, "17 × 2 (teto de crítico de habilidade)");
  assert.ok(res.notes.some((n) => /teto 2x/i.test(n)), res.notes.join(" | "));
});

test("PvP: skill em D20 15–19 continua 2x; skill mágica em D20 20 também tem teto", () => {
  const attacker = charWith("Atacante", { atk: 17, atkMgc: 14 });
  const defender = charWith("Defensor", { def: 0, res: 0, hp: 500 });
  for (const roll of [15, 19]) {
    const res = resolveAttack({
      attacker, defender, kind: "physical",
      skill: skill("ataque"), attackerRoll: roll, defenderRoll: 1,
    });
    assert.equal(res.critMult, 2, `D20 ${roll}`);
    assert.equal(res.damage, 34, `D20 ${roll}`);
  }
  const magic = resolveAttack({
    attacker, defender, kind: "magical",
    skill: skill("ataque-magico"), attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(magic.critMult, 2);
  assert.equal(magic.damage, 28, "ATK MGC 14 × 2");
});

test("PvP: ataque básico em D20 20 continua 3x", () => {
  const attacker = charWith("Atacante", { atk: 17 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });
  const res = resolveAttack({
    attacker, defender, kind: "physical", attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(res.hit, true);
  assert.equal(res.critMult, 3, "básico não tem teto");
  assert.ok(res.notes.some((n) => /Crítico ×3/.test(n)), res.notes.join(" | "));
});

test("PvE: skill em D20 20 causa 2x e em 15–19 causa 2x", () => {
  const attacker = charWith("Atacante", { atk: 17 });
  const enemy = enemyWith("Alvo", { def: 0 });
  for (const roll of [15, 19, 20]) {
    const res = resolveEnemyAttack({
      attacker, defender: enemy, kind: "physical",
      skill: skill("ataque"), attackerRoll: roll, defenderRoll: 1,
    });
    assert.equal(res.hit, true, `D20 ${roll}`);
    assert.equal(res.critMult, 2, `D20 ${roll}`);
    assert.equal(res.damage, 34, `D20 ${roll}`);
  }
});

// ------------------------------------------- crítico próprio / multi-hit

test("PvP: Chamas Críticas (crítico próprio) não critica nem em D20 20", () => {
  const attacker = charWith("Hilak", { atkMgc: 14 });
  const defender = charWith("Defensor", { res: 0, hp: 500 });
  const res = resolveAttack({
    attacker, defender, kind: "magical",
    skill: kitSkill(hilakKit, "hilak-chamas-criticas"),
    attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(res.hit, true);
  assert.equal(res.critMult, 1);
  assert.equal(res.damage, 14, "ATK MGC cheio, sem multiplicador");
  assert.ok(
    res.notes.some((n) => /já tem crítico próprio/i.test(n)),
    res.notes.join(" | "),
  );
  assert.ok(
    !res.log.some((entry) => entry.kind === "crit"),
    "log não pode sugerir crítico que não houve",
  );
});

test("PvP: Jogo do Dedão (multi-hit, 3 golpes) não critica nem em D20 20", () => {
  const attacker = charWith("Carrara", { atk: 17 });
  const defender = charWith("Defensor", { def: 0, hp: 500 });
  const res = resolveAttack({
    attacker, defender, kind: "physical",
    skill: kitSkill(carraraKit, "carrara-jogo-dedao"),
    attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(res.hit, true);
  assert.equal(res.critMult, 1);
  assert.equal(res.damage, 17, "ATK cheio, sem multiplicador");
  assert.ok(
    res.notes.some((n) => /dano mais de uma vez/i.test(n)),
    res.notes.join(" | "),
  );
});

test("PvP/PvE: Batata Quente (crítico próprio de 3x) não critica nem em D20 20", () => {
  const attacker = charWith("Carrara", { atkMgc: 14 });
  const defender = charWith("Defensor", { res: 0, hp: 500 });
  const batata = kitSkill(carraraKit, "carrara-batata-quente");

  const pvp = resolveAttack({
    attacker, defender, kind: "magical",
    skill: batata, attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(pvp.hit, true);
  assert.equal(pvp.critMult, 1);
  assert.equal(pvp.damage, 14, "ATK MGC cheio, sem multiplicador de D20");
  assert.ok(
    pvp.notes.some((n) => /já tem crítico próprio/i.test(n)),
    pvp.notes.join(" | "),
  );
  assert.ok(
    !pvp.log.some((entry) => entry.kind === "crit"),
    "log não pode sugerir crítico que não houve",
  );

  const enemy = enemyWith("Alvo", { res: 0 });
  const pve = resolveEnemyAttack({
    attacker, defender: enemy, kind: "magical",
    skill: batata, attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(pve.critMult, 1);
  assert.equal(pve.damage, 14);
});

test("PvE: crítico próprio e multi-hit também não criticam", () => {
  const attacker = charWith("Atacante", { atk: 17, atkMgc: 14 });
  const enemy = enemyWith("Alvo", { def: 0, res: 0 });

  const own = resolveEnemyAttack({
    attacker, defender: enemy, kind: "magical",
    skill: kitSkill(hilakKit, "hilak-chamas-criticas"),
    attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(own.critMult, 1);
  assert.equal(own.damage, 14);

  const multi = resolveEnemyAttack({
    attacker, defender: enemy, kind: "physical",
    skill: kitSkill(carraraKit, "carrara-jogo-dedao"),
    attackerRoll: 20, defenderRoll: 1,
  });
  assert.equal(multi.critMult, 1);
  assert.equal(multi.damage, 17);
});

// ---------------------------------------------------------- detecção

test("detecção: exemplos reais do jogo", () => {
  // Crítico próprio
  assert.equal(skillCritBlock(kitSkill(hilakKit, "hilak-chamas-criticas")), "critico-proprio");
  assert.equal(
    skillCritBlock(skill("ataque", { description: "Causa dano crítico ao alvo." })),
    "critico-proprio",
  );
  // Multiplicador de dano no efeito = crítico próprio (Batata Quente ×3)
  assert.equal(skillCritBlock(kitSkill(carraraKit, "carrara-batata-quente")), "critico-proprio");
  assert.equal(
    skillCritBlock(skill("ataque-magico", { description: "Explode causando dano = turno ×3." })),
    "critico-proprio",
  );
  assert.equal(
    skillCritBlock(skill("ataque", { description: "Causa dano x2 no alvo." })),
    "critico-proprio",
  );
  // Multi-hit
  assert.equal(skillCritBlock(kitSkill(carraraKit, "carrara-jogo-dedao")), "multi-hit");
  assert.equal(skillCritBlock(bossSkill("wendigo", "Fome que Avança")), "multi-hit");
  assert.equal(skillCritBlock(bossSkill("fenrir", "Garras Rachadoras")), "multi-hit");
  assert.equal(
    skillCritBlock(skill("ataque", { commandText: "/explosão [4d5] /combustão [4d5]" })),
    "multi-hit",
    "commandText com 2 dados de dano = dano mais de uma vez",
  );
  // Crita normalmente (com teto 2x): um dado extra é o "+ efeito"
  assert.equal(skillCritBlock(kitSkill(aylesKit, "ayles-corte-aereo")), null);
  assert.equal(skillCritBlock(kitSkill(ritaKit, "rita-colapso-eixo-temporal")), null);
  assert.equal(skillCritBlock(kitSkill(carraraKit, "carrara-plop")), null);
  // Dimensão de área ("3×3", "40 x 40") e "Nx por batalha" (uso)
  // não são multiplicação de dano — não bloqueiam
  assert.equal(
    skillCritBlock(skill("ataque-magico", { description: "Zona 3×3. Todos dentro são presos." })),
    null,
  );
  assert.equal(
    skillCritBlock(skill("ataque-magico", { description: "Área de 40 x 40 ao redor do alvo." })),
    null,
  );
  assert.equal(
    skillCritBlock(skill("ataque-magico", { description: "Explosão em área 5 × 5." })),
    null,
  );
  assert.equal(
    skillCritBlock(skill("ataque", { description: "Troca de lugar com o alvo, até 3x por combate (1x por batalha)." })),
    null,
  );
  assert.equal(
    skillCritBlock(skill("ataque-magico", { commandText: "/explosão [4d12]" })),
    null,
    "um único dado extra não bloqueia",
  );
  assert.equal(skillCritBlock(skill("ataque")), null);
  assert.equal(skillCritBlock(null), null);
});
