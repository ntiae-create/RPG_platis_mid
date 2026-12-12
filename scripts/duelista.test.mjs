/**
 * Testes do Duelista — Domínio do Duelo (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts). A ligação na loja (Domínio
 * isolando participantes, Clone como entidade, promoção, vitória/
 * derrota, PvP/PvE) fica em src/lib/store-duelista.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026): cada acerto +1 stack;
 * aos 3, puxa o inimigo para um Domínio separado; Clone com 50%
 * dos atributos; se Original ou Clone cair, o outro vira o
 * Original com atributos normais; vitória reseta os stacks e a
 * próxima ativação pode levar até 2 atingidos; perder = EST
 * zerado, fora de combate; +25% contra o alvo marcado já
 * funcionava e continua. Decisões da implementação (documentadas
 * em duelista.md): "separado" = isolamento de interação na mesma
 * ordem de turnos; formatos 2x1/2x2/3x1 = puxados x lado do
 * Duelista, com capacidade crescendo 1 → 2 → 3 a cada vitória;
 * Clone é ação do turno + 10 EST, 1 por ativação do Domínio;
 * puxados são os atingidos durante os 3 acertos; habilidades usam
 * EST (MP vira EST, exceto ataque combinado mágico).
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Artífice):
 *   node --test --loader /tmp/alias-loader.mjs scripts/duelista.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as duelistaModule from "../src/lib/passives/class-rules-b.ts";

const {
  DUELISTA_CLONE_EST_COST,
  DUELISTA_STACKS_TO_DOMAIN,
  DUELISTA_DOMAIN_MAX_PULL,
  classDuelistaOnHit,
  classDuelistaDomain,
  classDuelistaDomains,
  classDuelistaDomainOf,
  classDuelistaCanInteract,
  classDuelistaStacks,
  classDuelistaVictories,
  classDuelistaCapacity,
  classDuelistaPendingDomain,
  classDuelistaOpenDomain,
  classDuelistaCloseDomain,
  classDuelistaResetStacks,
  classDuelistaCloneStats,
  classDuelistaCanCreateClone,
  classDuelistaRegisterClone,
  classDuelistaClone,
  classDuelistaIsClone,
  classDuelistaCloneOwner,
  classDuelistaRemoveClone,
  classDuelistaSkillCost,
} = duelistaModule;

function char(id, classId = "duelista") {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "fisico",
    level: 10,
    brasaoXp: 0,
    equipment: {},
    allocated: {},
    skills: [],
    current: { hp: 90, mp: 60, est: 50, san: 0 },
  };
}

const freshState = () => ({ entries: [] });
const OWNER = { hp: 300, mp: 120, est: 80, san: 90, atk: 60, atkMgc: 0, def: 30, res: 60, agi: 40, int: 20 };

function hit3(state, du, targets) {
  let last;
  for (const target of targets) last = classDuelistaOnHit(state, du, target);
  return last;
}

describe("Duelista — stacks e abertura do Domínio", () => {
  it("constantes: Clone 10 EST, 3 stacks, teto de 3 puxados", () => {
    assert.equal(DUELISTA_CLONE_EST_COST, 10);
    assert.equal(DUELISTA_STACKS_TO_DOMAIN, 3);
    assert.equal(DUELISTA_DOMAIN_MAX_PULL, 3);
  });

  it("cada acerto +1 stack; aos 3, +25% e abertura pendente", () => {
    const state = freshState();
    const du = char("du-1");
    assert.deepEqual(classDuelistaOnHit(state, du, "alvo"), { mult: 1, note: "Duelo 1/3" });
    assert.equal(classDuelistaStacks(state, du.id), 1);
    assert.equal(classDuelistaOnHit(state, du, "alvo").mult, 1);
    assert.equal(classDuelistaStacks(state, du.id), 2);
    assert.equal(classDuelistaPendingDomain(state, du.id), null);
    const third = classDuelistaOnHit(state, du, "alvo");
    assert.equal(third.mult, 1.25, "golpe que abre causa +25%");
    assert.match(third.note, /3 stacks/);
    assert.equal(classDuelistaStacks(state, du.id), 3, "stacks ficam em 3 até vitória/derrota");
    assert.deepEqual(classDuelistaPendingDomain(state, du.id), ["alvo"]);
  });

  it("candidatos a puxar: o do golpe que abre primeiro, depois os atingidos mais recentes", () => {
    const state = freshState();
    const du = char("du-1");
    hit3(state, du, ["a", "b", "c"]);
    assert.deepEqual(classDuelistaPendingDomain(state, du.id), ["c", "b", "a"]);
    const state2 = freshState();
    hit3(state2, du, ["a", "b", "a"]);
    assert.deepEqual(classDuelistaPendingDomain(state2, du.id), ["a", "b"], "sem repetir atingido");
  });

  it("não-Duelista não acumula", () => {
    const state = freshState();
    assert.deepEqual(classDuelistaOnHit(state, char("x", "guerreiro"), "alvo"), { mult: 1 });
    assert.equal(state.entries.length, 0);
  });

  it("Domínio não abriu: stacks zeram e pendente limpa", () => {
    const state = freshState();
    const du = char("du-1");
    hit3(state, du, ["a", "a", "a"]);
    classDuelistaResetStacks(state, du);
    assert.equal(classDuelistaStacks(state, du.id), 0);
    assert.equal(classDuelistaPendingDomain(state, du.id), null);
    assert.equal(classDuelistaDomain(state, du.id), null);
  });
});

describe("Duelista — Domínio aberto, isolamento e +25%", () => {
  it("abrir registra puxados; dentro, +25% contra puxado e sem stack novo", () => {
    const state = freshState();
    const du = char("du-1");
    hit3(state, du, ["a", "a", "a"]);
    const domain = classDuelistaOpenDomain(state, du, ["a"]);
    assert.equal(domain.ownerId, du.id);
    assert.deepEqual(domain.pulledIds, ["a"]);
    assert.equal(domain.cloneId, null);
    assert.equal(classDuelistaPendingDomain(state, du.id), null);
    assert.equal(classDuelistaOnHit(state, du, "a").mult, 1.25, "+25% contra o marcado/puxado");
    assert.equal(classDuelistaStacks(state, du.id), 3, "sem stack novo dentro do Domínio");
    assert.equal(classDuelistaOnHit(state, du, "fora").mult, 1, "sem +25% contra quem está fora");
  });

  it("isolamento: só interage quem está no mesmo Domínio (ou nenhum)", () => {
    const state = freshState();
    const du = char("du-1");
    classDuelistaRegisterClone(state, du, "clone-1");
    hit3(state, du, ["a", "b", "a"]);
    classDuelistaOpenDomain(state, du, ["a", "b"]);
    assert.deepEqual(classDuelistaDomainOf(state, du.id), { ownerId: du.id, side: "duelista" });
    assert.deepEqual(classDuelistaDomainOf(state, "clone-1"), { ownerId: du.id, side: "duelista" });
    assert.deepEqual(classDuelistaDomainOf(state, "a"), { ownerId: du.id, side: "pulled" });
    assert.equal(classDuelistaDomainOf(state, "fora"), null);
    // dentro x dentro
    assert.equal(classDuelistaCanInteract(state, du.id, "a"), true);
    assert.equal(classDuelistaCanInteract(state, "clone-1", "b"), true);
    assert.equal(classDuelistaCanInteract(state, "a", du.id), true);
    // dentro x fora (nos dois sentidos)
    assert.equal(classDuelistaCanInteract(state, du.id, "fora"), false);
    assert.equal(classDuelistaCanInteract(state, "fora", "a"), false);
    assert.equal(classDuelistaCanInteract(state, "a", "fora"), false);
    assert.equal(classDuelistaCanInteract(state, "fora", "clone-1"), false);
    // fora x fora e consigo mesmo
    assert.equal(classDuelistaCanInteract(state, "fora", "outro-fora"), true);
    assert.equal(classDuelistaCanInteract(state, "a", "a"), true);
    assert.equal(classDuelistaDomains(state).length, 1);
  });

  it("puxado por outro Duelista não acumula stacks", () => {
    const state = freshState();
    const du = char("du-1");
    const rival = char("du-2");
    hit3(state, du, [rival.id, rival.id, rival.id]);
    classDuelistaOpenDomain(state, du, [rival.id]);
    const r = classDuelistaOnHit(state, rival, du.id);
    assert.equal(r.mult, 1);
    assert.match(r.note, /Domínio alheio/);
    assert.equal(classDuelistaStacks(state, rival.id), 0);
  });
});

describe("Duelista — vitória, derrota e capacidade (2x1, 2x2, 3x1)", () => {
  it("vitória reseta stacks e a próxima ativação leva até 2; depois até 3 (teto)", () => {
    const state = freshState();
    const du = char("du-1");
    assert.equal(classDuelistaCapacity(state, du.id), 1, "1ª ativação leva 1");
    hit3(state, du, ["a", "a", "a"]);
    classDuelistaOpenDomain(state, du, ["a"]);
    const closed = classDuelistaCloseDomain(state, du, "victory");
    assert.equal(classDuelistaStacks(state, du.id), 0, "vitória reseta os stacks");
    assert.equal(classDuelistaDomain(state, du.id), null);
    assert.equal(closed.victories, 1);
    assert.equal(classDuelistaCapacity(state, du.id), 2, "próxima ativação pode levar até 2");
    hit3(state, du, ["a", "b", "a"]);
    classDuelistaOpenDomain(state, du, ["a", "b"]);
    classDuelistaCloseDomain(state, du, "victory");
    assert.equal(classDuelistaCapacity(state, du.id), 3, "seguinte até 3 (o 3x1)");
    hit3(state, du, ["a", "b", "c"]);
    classDuelistaOpenDomain(state, du, ["c", "b", "a"]);
    classDuelistaCloseDomain(state, du, "victory");
    assert.equal(classDuelistaCapacity(state, du.id), 3, "teto de 3 puxados");
    assert.equal(classDuelistaVictories(state, du.id), 3);
  });

  it("derrota reseta stacks sem aumentar a capacidade", () => {
    const state = freshState();
    const du = char("du-1");
    hit3(state, du, ["a", "a", "a"]);
    classDuelistaOpenDomain(state, du, ["a"]);
    const closed = classDuelistaCloseDomain(state, du, "defeat");
    assert.equal(classDuelistaStacks(state, du.id), 0);
    assert.equal(closed.victories, 0);
    assert.equal(classDuelistaCapacity(state, du.id), 1);
    assert.equal(classDuelistaDomain(state, du.id), null);
  });
});

describe("Duelista — Clone 50% e limites", () => {
  it("Clone tem 50% de todos os atributos (para baixo, HP mín. 1)", () => {
    assert.deepEqual(classDuelistaCloneStats(OWNER), {
      hp: 150, mp: 60, est: 40, san: 45,
      atk: 30, atkMgc: 0, def: 15, res: 30, agi: 20, int: 10,
    });
    assert.equal(classDuelistaCloneStats({ ...OWNER, hp: 1, atk: 3 }).hp, 1);
    assert.equal(classDuelistaCloneStats({ ...OWNER, atk: 3 }).atk, 1);
  });

  it("máx. 1 Clone em campo; registro e remoção", () => {
    const state = freshState();
    const du = char("du-1");
    assert.equal(classDuelistaCanCreateClone(state, du).ok, true);
    classDuelistaRegisterClone(state, du, "clone-1");
    assert.equal(classDuelistaClone(state, du.id), "clone-1");
    assert.equal(classDuelistaIsClone(state, "clone-1"), true);
    assert.equal(classDuelistaCloneOwner(state, "clone-1"), du.id);
    assert.equal(classDuelistaCanCreateClone(state, du).ok, false);
    assert.match(classDuelistaCanCreateClone(state, du).reason, /já está em campo/);
    assert.deepEqual(classDuelistaRemoveClone(state, "clone-1"), { removed: true, ownerId: du.id });
    assert.equal(classDuelistaClone(state, du.id), null);
    assert.equal(classDuelistaCanCreateClone(state, du).ok, true, "fora do Domínio pode refazer");
  });

  it("1 Clone por ativação: criado antes entra junto e não refaz dentro", () => {
    const state = freshState();
    const du = char("du-1");
    classDuelistaRegisterClone(state, du, "clone-1");
    hit3(state, du, ["a", "a", "a"]);
    const domain = classDuelistaOpenDomain(state, du, ["a"]);
    assert.equal(domain.cloneId, "clone-1", "Clone entra no Domínio com o Original");
    classDuelistaRemoveClone(state, "clone-1");
    assert.equal(classDuelistaCanCreateClone(state, du).ok, false);
    assert.match(classDuelistaCanCreateClone(state, du).reason, /1 Clone por ativação/);
    classDuelistaCloseDomain(state, du, "victory");
    assert.equal(classDuelistaCanCreateClone(state, du).ok, true, "Domínio fechou: pode criar de novo");
  });

  it("criado dentro do Domínio também conta como o da ativação", () => {
    const state = freshState();
    const du = char("du-1");
    hit3(state, du, ["a", "a", "a"]);
    classDuelistaOpenDomain(state, du, ["a"]);
    assert.equal(classDuelistaCanCreateClone(state, du).ok, true);
    classDuelistaRegisterClone(state, du, "clone-1");
    assert.equal(classDuelistaDomain(state, du.id).cloneId, "clone-1");
    classDuelistaRemoveClone(state, "clone-1");
    assert.equal(classDuelistaCanCreateClone(state, du).ok, false);
  });
});

describe("Duelista — habilidades utilizam EST", () => {
  it("custo de MP vira EST, exceto ataque combinado mágico", () => {
    assert.deepEqual(
      classDuelistaSkillCost("duelista", "ataque", { hp: 0, mp: 8, est: 3 }),
      { hp: 0, mp: 0, est: 11 },
    );
    assert.deepEqual(
      classDuelistaSkillCost("duelista", "buff", { hp: 2, mp: 5, est: 0 }),
      { hp: 2, mp: 0, est: 5 },
    );
    assert.deepEqual(
      classDuelistaSkillCost("duelista", "ataque-magico", { hp: 0, mp: 8, est: 3 }),
      { hp: 0, mp: 8, est: 3 },
      "ataque combinado mágico mantém MP",
    );
    assert.deepEqual(
      classDuelistaSkillCost("mago", "ataque", { hp: 0, mp: 8, est: 3 }),
      { hp: 0, mp: 8, est: 3 },
      "outras classes intactas",
    );
  });
});
