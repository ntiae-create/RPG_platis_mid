/**
 * Testes do Artífice — Mestre das Criações (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e o agregador de modificadores
 * (class-rules-a.ts, para provar que os bônus fixos antigos saíram).
 * A ligação na loja (criar gasta ação + 10 MP, entidade entra e age
 * depois do Artífice, destruído pode ser refeito, limpeza) fica em
 * src/lib/store-artifice.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026): cada projeto é entidade
 * própria controlada pelo Artífice — Projeto 1 = 1/3 dos básicos,
 * HP e MP; Projeto 2 = 2/3; Projeto 3 = 100% básicos, 90% HP/MP;
 * completando os 3, Engenhoca Viva = 175% básicos, 100% HP/MP. Os
 * bônus fixos atuais ao Artífice saem. Decisões da implementação
 * (documentadas em artifice.md): criar é a ação do turno e custa
 * 10 MP (inclusive a Engenhoca); projetos coexistem (1 de cada),
 * ordem obrigatória 1→2→3→Engenhoca, "completado" não se perde ao
 * destruir, destruído pode ser refeito, Engenhoca soma; EST/SAN na
 * mesma fração do HP/MP.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Invocador):
 *   node --test --loader /tmp/alias-loader.mjs scripts/artifice.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as artificeModule from "../src/lib/passives/class-rules-b.ts";
import { classAttackerStatMods } from "../src/lib/passives/class-rules-a.ts";

const {
  ARTIFICE_PROJECT_MP_COST,
  ARTIFICE_ENGENHOCA_TIER,
  ARTIFICE_PROJECTS,
  classArtificeProject,
  classArtificeProjectStats,
  classArtificeCompleted,
  classArtificeCanEngenhoca,
  classArtificeCanCreate,
  classArtificeMarkCompleted,
  classArtificeRegisterProject,
  classArtificeProjects,
  classArtificeIsProject,
  classArtificeRemoveProject,
} = artificeModule;

function char(id, classId = "artifice") {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "magico",
    level: 10,
    brasaoXp: 0,
    equipment: {},
    allocated: {},
    skills: [],
    current: { hp: 90, mp: 60, est: 0, san: 0 },
  };
}

const freshState = () => ({ entries: [] });
// Divisível por 3, 10 e 4 para as frações saírem exatas.
const OWNER = { hp: 300, mp: 120, est: 60, san: 90, atk: 60, atkMgc: 90, def: 30, res: 60, agi: 30, int: 120 };

describe("Artífice — frações exatas dos projetos e da Engenhoca", () => {
  it("custo 10 MP, Engenhoca é o tier 4, 4 criações", () => {
    assert.equal(ARTIFICE_PROJECT_MP_COST, 10);
    assert.equal(ARTIFICE_ENGENHOCA_TIER, 4);
    assert.equal(ARTIFICE_PROJECTS.length, 4);
    assert.equal(classArtificeProject(4).name, "Engenhoca Viva");
    assert.equal(classArtificeProject(5), null);
    assert.equal(classArtificeProject(0), null);
  });

  it("Projeto 1 = 1/3 de básicos, HP, MP (e EST/SAN)", () => {
    assert.deepEqual(classArtificeProjectStats(OWNER, 1), {
      hp: 100, mp: 40, est: 20, san: 30,
      atk: 20, atkMgc: 30, def: 10, res: 20, agi: 10, int: 40,
    });
  });

  it("Projeto 2 = 2/3 de básicos, HP, MP (e EST/SAN)", () => {
    assert.deepEqual(classArtificeProjectStats(OWNER, 2), {
      hp: 200, mp: 80, est: 40, san: 60,
      atk: 40, atkMgc: 60, def: 20, res: 40, agi: 20, int: 80,
    });
  });

  it("Projeto 3 = 100% dos básicos, 90% HP/MP (e EST/SAN)", () => {
    assert.deepEqual(classArtificeProjectStats(OWNER, 3), {
      hp: 270, mp: 108, est: 54, san: 81,
      atk: 60, atkMgc: 90, def: 30, res: 60, agi: 30, int: 120,
    });
  });

  it("Engenhoca Viva = 175% dos básicos, 100% HP/MP (e EST/SAN)", () => {
    assert.deepEqual(classArtificeProjectStats(OWNER, 4), {
      hp: 300, mp: 120, est: 60, san: 90,
      atk: 105, atkMgc: 157, def: 52, res: 105, agi: 52, int: 210,
    });
  });

  it("arredonda para baixo, HP nunca nasce zerado, tier inválido é null", () => {
    const fraco = { ...OWNER, hp: 2, atk: 2 };
    assert.equal(classArtificeProjectStats(fraco, 1).hp, 1);
    assert.equal(classArtificeProjectStats(fraco, 1).atk, 0);
    assert.equal(classArtificeProjectStats(OWNER, 9), null);
  });
});

describe("Artífice — ordem, conclusão e desbloqueio da Engenhoca", () => {
  it("ordem obrigatória 1→2→3→Engenhoca", () => {
    const state = freshState();
    const art = char("art-1");
    assert.equal(classArtificeCanCreate(state, art, 1).ok, true);
    assert.equal(classArtificeCanCreate(state, art, 2).ok, false, "sem o Projeto 1 não cria o 2");
    assert.match(classArtificeCanCreate(state, art, 2).reason, /complete o Projeto 1/);
    assert.equal(classArtificeCanCreate(state, art, 4).ok, false);
    assert.match(classArtificeCanCreate(state, art, 4).reason, /completar os 3 projetos/);
    assert.equal(classArtificeCanEngenhoca(state, art), false);

    classArtificeMarkCompleted(state, art, 1);
    assert.deepEqual(classArtificeCompleted(state, art.id), [1]);
    assert.equal(classArtificeCanCreate(state, art, 2).ok, true);
    assert.equal(classArtificeCanCreate(state, art, 3).ok, false, "sem o Projeto 2 não cria o 3");

    classArtificeMarkCompleted(state, art, 2);
    assert.equal(classArtificeCanCreate(state, art, 4).ok, false, "2 de 3 ainda não libera");
    const marked = classArtificeMarkCompleted(state, art, 3);
    assert.deepEqual(marked.completed, [1, 2, 3]);
    assert.match(marked.note, /Engenhoca Viva desbloqueada/);
    assert.equal(classArtificeCanEngenhoca(state, art), true);
    assert.equal(classArtificeCanCreate(state, art, 4).ok, true, "completar os 3 desbloqueia a Engenhoca");
  });

  it("máx. 1 de cada tier em campo; destruído libera o tier e mantém o progresso", () => {
    const state = freshState();
    const art = char("art-1");
    classArtificeMarkCompleted(state, art, 1);
    classArtificeRegisterProject(state, art, "proj-1", 1, "Projeto 1 de art-1");
    assert.equal(classArtificeCanCreate(state, art, 1).ok, false, "já em campo não duplica");
    assert.match(classArtificeCanCreate(state, art, 1).reason, /já está em campo/);
    assert.equal(classArtificeIsProject(state, "proj-1"), true);
    assert.equal(classArtificeProjects(state, art.id).length, 1);

    const removed = classArtificeRemoveProject(state, "proj-1");
    assert.equal(removed.removed, true);
    assert.equal(removed.ownerId, art.id);
    assert.equal(removed.tier, 1);
    assert.equal(classArtificeIsProject(state, "proj-1"), false);
    assert.deepEqual(classArtificeCompleted(state, art.id), [1], "progresso fica");
    assert.equal(classArtificeCanCreate(state, art, 1).ok, true, "destruído pode ser refeito");
    assert.equal(classArtificeRemoveProject(state, "proj-1").removed, false);
  });

  it("projetos coexistem e a lista sai ordenada por tier, por dono", () => {
    const state = freshState();
    const art = char("art-1");
    const outro = char("art-2");
    for (const tier of [1, 2, 3]) classArtificeMarkCompleted(state, art, tier);
    classArtificeRegisterProject(state, art, "p3", 3, "Projeto 3");
    classArtificeRegisterProject(state, art, "p1", 1, "Projeto 1");
    classArtificeRegisterProject(state, art, "p4", 4, "Engenhoca Viva");
    classArtificeRegisterProject(state, art, "p2", 2, "Projeto 2");
    classArtificeRegisterProject(state, outro, "px", 1, "Projeto 1 do outro");
    assert.deepEqual(
      classArtificeProjects(state, art.id).map((p) => p.tier),
      [1, 2, 3, 4],
      "os 3 + Engenhoca ao mesmo tempo (ela soma)",
    );
    assert.equal(classArtificeProjects(state).length, 5);
    assert.equal(classArtificeCanCreate(state, char("g-1", "guerreiro"), 1).ok, false);
    assert.equal(classArtificeCanCreate(state, art, 9).ok, false);
  });
});

describe("Artífice — bônus fixos antigos não existem mais", () => {
  it("agregador não dá +ATK/DEF/AGI/ATK MGC ao Artífice com projetos", () => {
    const state = freshState();
    const art = char("art-1");
    for (const tier of [1, 2, 3, 4]) {
      classArtificeMarkCompleted(state, art, tier);
      classArtificeRegisterProject(state, art, `p${tier}`, tier, `Projeto ${tier}`);
    }
    const mods = classAttackerStatMods(state, art, OWNER.hp, OWNER);
    assert.deepEqual(mods, {}, "nenhum bônus fixo ao dono (antes: até +3 ATK/DEF, +2 AGI/ATK MGC)");
    assert.equal(artificeModule.classArtificeProjectMods, undefined, "função antiga removida");
    assert.equal(artificeModule.classArtificeSetProject, undefined, "registro antigo removido");
  });
});
