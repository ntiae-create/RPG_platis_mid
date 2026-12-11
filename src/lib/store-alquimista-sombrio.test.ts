/**
 * Testes da LIGAÇÃO do Alquimista Sombrio na loja (store.ts) —
 * Alquimia Profana + Corrosão Profana.
 *
 * Decisão do Jota (11/12/2026): o veneno vem de TODAS as skills dele —
 * qualquer skill do Alquimista Sombrio que envenene arma a Corrosão
 * Profana (próximos 2 ataques bem-sucedidos contra o alvo aplicam
 * Corrosão por 2 turnos, −4 HP/turno, não removível por limpeza).
 *
 * Também cobre o sacrifício: o custo de 5% do HP máximo era calculado
 * mas nunca descontado na loja — agora desconta (piso de 1 HP) e, se
 * deixar o Alquimista com ≤20% de HP, a Alquimia Profana (+3 ATK
 * MGC/+3 INT) é anunciada e passa a valer do próximo cálculo.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Druida e do Cavaleiro Celeste. Dado
 * determinístico: os D20s sempre dão 11 (0,50–0,54); no empate, o
 * desempate físico favorece o atacante (ATK alocado > DEF 0 do alvo)
 * → acerto sempre.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Skill } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function makeSkill(partial: Partial<Skill>): Skill {
  return {
    id: "skill-teste",
    slot: 0,
    name: "Skill de Teste",
    affinity: "trevas",
    description: "skill de teste do Alquimista Sombrio",
    type: "ataque",
    cost: { hp: 0, mp: 0, est: 0 },
    target: "unico",
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
    ...partial,
  };
}

function addSombrio(name = "Sombrio"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "alquimista-sombrio",
    affinityId: "trevas",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 100, agi: 20, atk: 20, atkMgc: 20 },
    skills: [
      makeSkill({
        id: "veneno-profano",
        name: "Veneno Profano",
        effects: [{ effectId: "poison", target: "defender", duration: 2, chance: 100 }],
      }),
      makeSkill({ id: "golpe-profano", slot: 1, name: "Golpe Profano" }),
    ],
  });
  const c = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...c.current, hp: finalStats(c).hp } });
  return ch.id;
}

function addTarget(name = "Alvo", agi = 10): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, hp: 300, agi } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addHealer(name = "Curandeiro"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "luz",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 100, agi: 15, atk: 20 },
    skills: [
      makeSkill({
        id: "limpeza-teste",
        name: "Limpeza",
        affinity: "luz",
        type: "buff",
        effects: [{ effectId: "clean", target: "defender", duration: 1, chance: 100 }],
      }),
    ],
  });
  const c = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...c.current, hp: finalStats(c).hp } });
  return ch.id;
}

function addEnemy(name = "Eco Oco", hp = 500): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, id);
}

function corEntry(targetId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === targetId && e.id.startsWith("class:alquimista-sombrio:corrosao:"),
  );
}

function effectOn(targetId: string, effectId: string) {
  return api().combatStatusEffects.find(
    (e) => e.targetId === targetId && e.id === effectId && e.stacks > 0,
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("PvE: skill que envenena arma a Corrosão; 2 acertos aplicam; tick de −4 HP no turno do inimigo (loja)", () => {
  fresh();
  const sombrio = addSombrio();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(sombrio);
  api().selectFighter("defender", enemy);

  const maxHp = finalStats(api().characters[sombrio]).hp;
  const hpBefore = api().characters[sombrio].current.hp;
  api().rollCombat("physical", "veneno-profano");

  assert.ok(effectOn(enemy, "poison"), "veneno aplicado no inimigo");
  assert.equal(corEntry(enemy)?.stacks, 2, "Corrosão armada com 2 acertos");
  assert.equal(effectOn(enemy, "corrosao"), undefined, "o golpe que envenena não aplica Corrosão");
  assert.match(logText(), /Corrosão Profana armada/);
  // Sacrifício: 5% do HP máximo descontado.
  assert.equal(
    api().characters[sombrio].current.hp,
    hpBefore - Math.max(1, Math.floor(maxHp * 0.05)),
    "sacrifício de 5% do HP máximo descontado",
  );

  // 1º ataque bem-sucedido depois do veneno → Corrosão entra.
  api().rollCombat("physical");
  assert.equal(effectOn(enemy, "corrosao")?.duration, 2, "Corrosão aplicada por 2 turnos");
  assert.equal(corEntry(enemy)?.stacks, 1);
  assert.match(logText(), /está Corroído/);

  // 2º acerto → consome o último; Corrosão continua (renova a duração).
  api().rollCombat("physical");
  assert.equal(corEntry(enemy)?.stacks, 0);
  assert.equal(corEntry(enemy)?.active, false);
  assert.ok(effectOn(enemy, "corrosao"), "Corrosão segue ativa");

  // Início do turno do inimigo: veneno (−2) + Corrosão (−4). O turno
  // do inimigo se resolve sozinho (ataque automático + nextTurn),
  // então um único nextTurn já passa pelo tick dele.
  const enemyHpBefore = api().combatEnemies[enemy].current.hp;
  api().nextTurn();
  assert.equal(
    api().combatEnemies[enemy].current.hp,
    enemyHpBefore - 6,
    "tick de veneno (2) + Corrosão (4) no início do turno",
  );
  assert.match(logText(), /perde 4 HP pela Corrosão/);
});

test("PvP: limpeza remove o veneno mas NÃO a Corrosão; tick de −4 HP no turno do alvo (loja)", () => {
  fresh();
  const sombrio = addSombrio();
  const healer = addHealer();
  const target = addTarget();
  api().startCombat();
  advanceTo(sombrio);
  api().selectFighter("defender", target);
  api().rollCombat("physical", "veneno-profano");
  assert.ok(effectOn(target, "poison"), "alvo envenenado");
  assert.equal(corEntry(target)?.stacks, 2);

  // Acerto seguinte aplica a Corrosão no personagem.
  api().rollCombat("physical");
  assert.ok(effectOn(target, "corrosao"), "Corrosão aplicada no alvo");

  // Aliado usa Limpeza no alvo: veneno sai, Corrosão fica.
  advanceTo(healer);
  api().selectFighter("defender", target);
  api().rollCombat("physical", "limpeza-teste");
  assert.equal(effectOn(target, "poison"), undefined, "veneno removido pela limpeza");
  assert.ok(effectOn(target, "corrosao"), "Corrosão NÃO sai na limpeza");
  assert.ok(effectOn(target, "clean"), "imunidade da limpeza aplicada");

  // Início do turno do alvo: só a Corrosão (−4), sem veneno.
  const hpBefore = api().characters[target].current.hp;
  advanceTo(target);
  assert.equal(api().characters[target].current.hp, hpBefore - 4, "tick da Corrosão: −4 HP");
});

test("sacrifício que derruba para ≤20% anuncia a Alquimia Profana (loja)", () => {
  fresh();
  const sombrio = addSombrio();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(sombrio);
  api().selectFighter("defender", enemy);

  const maxHp = finalStats(api().characters[sombrio]).hp;
  const hpStart = Math.floor(maxHp * 0.24);
  const c = api().characters[sombrio];
  api().patchCharacter(sombrio, { current: { ...c.current, hp: hpStart } });

  api().rollCombat("physical", "golpe-profano");
  const hpAfter = api().characters[sombrio].current.hp;
  assert.equal(hpAfter, hpStart - Math.max(1, Math.floor(maxHp * 0.05)));
  assert.ok(hpAfter * 5 <= maxHp, "caiu para a faixa de ≤20%");
  assert.match(logText(), /Alquimia Profana ativa/);
});

test("sacrifício tem piso de 1 HP — não mata o Alquimista (loja)", () => {
  fresh();
  const sombrio = addSombrio();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(sombrio);
  api().selectFighter("defender", enemy);
  const c = api().characters[sombrio];
  api().patchCharacter(sombrio, { current: { ...c.current, hp: 2 } });
  api().rollCombat("physical", "golpe-profano");
  assert.equal(api().characters[sombrio].current.hp, 1, "fica com 1 HP");
});

test("skill sem veneno não arma a Corrosão (loja)", () => {
  fresh();
  const sombrio = addSombrio();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(sombrio);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical", "golpe-profano");
  assert.equal(corEntry(enemy), undefined, "sem veneno, sem arma");
  api().rollCombat("physical");
  assert.equal(effectOn(enemy, "corrosao"), undefined, "acerto sem arma não aplica Corrosão");
});
