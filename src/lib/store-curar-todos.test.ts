/**
 * Botão do mestre "Curar todos" (12/12/2026): HP, MP, EST e
 * Sanidade cheios da party inteira, com caído voltando ao combate.
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/store-curar-todos.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character } from "../data/types.ts";

const api = () => usePlatis.getState();

function makeChar(name: string, hp: number, isMaster = false): Character {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "luz",
    isMaster,
  });
  return { ...ch, current: { hp, mp: 3, est: 4, san: 5 } };
}

test("mestre restaura HP, MP, EST e Sanidade de todos os personagens da mesa", () => {
  const master = makeChar("Mestre", 2, true);
  const playerA = makeChar("Player A", 1);
  const playerB = makeChar("Player B", 0);
  const foraDaMesa = makeChar("Fora da mesa", 1);

  api().resetAll();
  api().setRole("mestre");
  api().addCharacter(structuredClone(master), true);
  api().addCharacter(structuredClone(playerA), false);
  api().addCharacter(structuredClone(playerB), false);
  // Personagem fora dos slots não é da party da mesa.
  usePlatis.setState((s) => ({
    characters: { ...s.characters, [foraDaMesa.id]: structuredClone(foraDaMesa) },
  }));

  // Combate ativo com Player B caído fora dos participantes.
  usePlatis.setState({
    combatActive: true,
    combatMode: "normal",
    combatParticipants: [master.id, playerA.id],
    combatOrder: [master.id, playerA.id],
    combatPositions: { [master.id]: { x: 1, y: 2 }, [playerA.id]: { x: 1, y: 4 } },
    combatMovement: {},
  });

  assert.equal(api().healAllCharacters(), 3);
  for (const ch of [master, playerA, playerB]) {
    const healed = api().characters[ch.id];
    const st = finalStats(ch);
    assert.equal(healed.current.hp, st.hp, `${ch.name} com HP cheio`);
    assert.equal(healed.current.mp, st.mp, `${ch.name} com MP cheio`);
    assert.equal(healed.current.est, st.est, `${ch.name} com EST cheio`);
    assert.equal(healed.current.san, st.san, `${ch.name} com Sanidade cheia`);
  }
  assert.equal(api().characters[foraDaMesa.id].current.hp, 1, "fora da mesa não cura");
  assert.equal(api().characters[foraDaMesa.id].current.mp, 3, "fora da mesa não restaura MP");
  assert.ok(api().combatParticipants.includes(playerB.id), "caído curado volta ao combate");
  assert.match(api().combatLog[0]?.text ?? "", /curou todos os personagens/);
});

test("jogador não consegue curar todos", () => {
  const player = makeChar("Player", 1);
  api().resetAll();
  api().setRole("jogador");
  api().addCharacter(structuredClone(player), true);
  assert.equal(api().healAllCharacters(), 0);
  assert.equal(api().characters[player.id].current.hp, 1);
  assert.equal(api().characters[player.id].current.mp, 3);
  assert.equal(api().characters[player.id].current.est, 4);
  assert.equal(api().characters[player.id].current.san, 5);
});
