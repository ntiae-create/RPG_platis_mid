import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CharacterCard } from "@/components/character/character-card";
import { RaceChangeButtons } from "@/components/character/race-change-buttons";
import { CombatPanel } from "@/components/combat/combat-panel";
import { InventoryPanel } from "@/components/inventory/inventory-panel";
import { ContinentGrid } from "@/components/map/continent-grid";
import { WorldMap } from "@/components/map/world-map";
import { ChatBubble } from "@/components/mesa/chat-bubble";
import { CtePanel } from "@/components/mesa/cte-panel";
import { MasterPanel } from "@/components/mesa/master-panel";
import { MesaShell } from "@/components/mesa/shell";
import { PersistGate } from "@/components/persist-gate";
import { SkillPanel } from "@/components/skills/skill-panel";
import { WorldPanel } from "@/components/world/world-panel";
import { usePlatis } from "@/lib/store";
import { isAuthorizedCombatMove } from "@/lib/combat-arena";
import type { Character } from "@/data/types";
import { P2PRoom } from "@/lib/multiplayer";
import {
  characterSyncFingerprint,
  mergeSnapshotCharacters,
  nextOwnCharacterToPublish,
} from "@/lib/multiplayer/character-sync";
import type { SkillP2PMessage, CombatMoveP2PMessage } from "@/lib/multiplayer/skill-events";
import type { TradeP2PMessage } from "@/lib/trade/types";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/mesa")({ component: MesaPage });


function createCombatSyncSnapshot() {
  const s = usePlatis.getState();
  const slotIds = s.slots.filter((id): id is string => Boolean(id));
  const ids = new Set([
    ...s.combatParticipants,
    ...s.combatOrder,
    ...s.combatXpParticipants,
    ...s.combatNpcIds,
    ...Object.keys(s.combatEnemies),
    ...slotIds,
    ...(s.attackerId ? [s.attackerId] : []),
    ...(s.defenderId ? [s.defenderId] : []),
  ]);

  return {
    combatActive: s.combatActive,
    combatMode: s.combatMode,
    combatParticipants: s.combatParticipants,
    combatXpParticipants: s.combatXpParticipants,
    combatNpcIds: s.combatNpcIds,
    combatPositions: s.combatPositions,
    combatMovement: s.combatMovement,
    allowBossEscape: s.allowBossEscape,
    attackerId: s.attackerId,
    defenderId: s.defenderId,
    combatEnemies: s.combatEnemies,
    combatStatusEffects: s.combatStatusEffects,
    combatPassiveState: s.combatPassiveState,
    combatArena: s.combatArena,
    worldBossCombat: s.worldBossCombat,
    worldBossId: s.worldBossId,
    combatOrder: s.combatOrder,
    combatTurnIndex: s.combatTurnIndex,
    combatRound: s.combatRound,
    combatLog: s.combatLog,
    lastRoll: s.lastRoll,
    pendingCounter: s.pendingCounter,
    combatXpAward: s.combatXpAward,
    slots: s.slots,
    characters: Object.fromEntries(
      [...ids].filter(id => s.characters[id]).map(id => [id, s.characters[id]])
    ),
    npcs: Object.fromEntries(
      [...ids].filter(id => s.npcs[id]).map(id => [id, s.npcs[id]])
    ),
  };
}

function MesaPage() {
  return (
    <PersistGate>
      <Mesa />
    </PersistGate>
  );
}

function Mesa() {
  const p2pRef = useRef<P2PRoom | null>(null);
  // Mensagens de negociação que não saíram (nenhum canal confiável
  // aberto na hora). Ficam na fila e são reenviadas quando um peer
  // fica pronto — entrega de item não pode sumir em silêncio.
  const pendingTradeMessagesRef = useRef<TradeP2PMessage[]>([]);
  const [p2pConnected, setP2pConnected] = useState(false);
  const [p2pPeers, setP2pPeers] = useState<{ id: string; name: string; role: "mestre" | "jogador"; connectionState: string }[]>([]);
  const [remoteCharacters, setRemoteCharacters] = useState<Record<string, Character>>({});
  const [peerReadyCount, setPeerReadyCount] = useState(0);
  const [characterSendCount, setCharacterSendCount] = useState(0);
  const nav = useNavigate();
  const selfId = usePlatis((s) => s.selfId);
  const ch = usePlatis((s) => (s.selfId ? s.characters[s.selfId] : null));
  const tab = usePlatis((s) => s.tab);
  const continentId = usePlatis((s) => s.continentId);
  const role = usePlatis((s) => s.role);
  const activeMasterEventId = usePlatis((s) => s.activeMasterEventId);
  const activeMasterEvent = usePlatis((s) =>
    activeMasterEventId ? s.masterEvents.find((event) => event.id === activeMasterEventId) ?? null : null,
  );
  const respondToCte = usePlatis((s) => s.respondToCte);
  const patchCharacter = usePlatis((s) => s.patchCharacter);
  const quests = usePlatis((s) => s.quests);
  const syncQuests = usePlatis((s) => s.syncQuests);
  const platisDate = usePlatis((s) => s.platisDate);
  const syncPlatisDate = usePlatis((s) => s.syncPlatisDate);

  useEffect(() => {
    if (!selfId) nav({ to: "/criar" });
  }, [selfId, nav]);

  useEffect(() => {
    if (!selfId || p2pRef.current) return;

    const room = new P2PRoom({
      room: "platis-main",
      selfId,
      name: ch?.name ?? "",
      role: role ?? "jogador",
      onConnected: () => {
        setP2pConnected(true);
        console.log("[Mesa P2P] conectado à sala");
      },
      onPeerReady: (peerId) => {
        setPeerReadyCount((count) => count + 1);
        console.log("[Mesa P2P] canal reliable pronto:", peerId);
        if (role === "mestre") {
          p2pRef.current?.send(
            { type: "quests-sync", quests: usePlatis.getState().quests },
            peerId,
          );
        }
        if (role === "mestre") {
          p2pRef.current?.send(
            { type: "calendar-sync", platisDate: usePlatis.getState().platisDate },
            peerId,
          );
        }
        if (role === "mestre") {
          p2pRef.current?.send({
            type: "combat-sync",
            snapshot: createCombatSyncSnapshot(),
          }, peerId);
        }

        // Negociações: reenvia o que ficou na fila e o estado das
        // propostas deste aparelho (pendentes enviadas e aceites
        // recebidos), para uma entrega feita com o outro lado fora
        // chegar ao reconectar. Quem recebe ignora duplicados.
        const queued = pendingTradeMessagesRef.current;
        pendingTradeMessagesRef.current = queued.filter(
          (message) => (p2pRef.current?.send(message, peerId) ?? 0) === 0,
        );
        const tradeState = usePlatis.getState();
        for (const proposal of tradeState.trades) {
          if (proposal.fromCharacterId === selfId && proposal.status === "pending") {
            p2pRef.current?.send({ type: "trade-upsert", proposal }, peerId);
          }
          if (proposal.toCharacterId === selfId && proposal.status === "accepted") {
            p2pRef.current?.send(
              {
                type: "trade-accept",
                tradeId: proposal.id,
                byCharacterId: proposal.toCharacterId,
                proposal,
              },
              peerId,
            );
          }
        }

        const currentCharacter = selfId
          ? usePlatis.getState().characters[selfId]
          : null;

        if (currentCharacter) {
          setCharacterSendCount((count) => count + 1);
          p2pRef.current?.send(
            { type: "character", character: currentCharacter },
            peerId,
          );
        }
      },
      onPeersChanged: (peers) => { setP2pPeers(peers); console.log("[Mesa P2P] peers:", peers); },
      onMessage: (from, data, channel) => {
        if (
          channel === "reliable" &&
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          data.type === "combat-sync" &&
          role !== "mestre"
        ) {
          const message = data as {
            type: "combat-sync";
            snapshot: Record<string, any>;
          };

          const masterPeer = p2pRef.current?.peerList().find(
            peer => peer.id === from && peer.role === "mestre"
          );

          if (masterPeer && message.snapshot) {
            const snapshot = message.snapshot;

            usePlatis.setState(current => ({
              combatActive: snapshot.combatActive,
              combatMode: snapshot.combatMode,
              combatParticipants: snapshot.combatParticipants,
              combatXpParticipants: snapshot.combatXpParticipants,
              combatNpcIds: snapshot.combatNpcIds,
              combatPositions: snapshot.combatPositions,
              combatMovement: snapshot.combatMovement ?? {},
              combatAirborne: snapshot.combatAirborne ?? {},
              allowBossEscape: snapshot.allowBossEscape,
              attackerId: snapshot.attackerId,
              defenderId: snapshot.defenderId,
              combatEnemies: snapshot.combatEnemies,
              combatStatusEffects: snapshot.combatStatusEffects,
              combatPassiveState: snapshot.combatPassiveState,
              combatArena: snapshot.combatArena,
              worldBossCombat: snapshot.worldBossCombat,
              worldBossId: snapshot.worldBossId,
              combatOrder: snapshot.combatOrder,
              combatTurnIndex: snapshot.combatTurnIndex,
              combatRound: snapshot.combatRound,
              combatLog: snapshot.combatLog,
              lastRoll: snapshot.lastRoll,
              pendingCounter: snapshot.pendingCounter,
              combatXpAward: snapshot.combatXpAward,
              ...(Array.isArray(snapshot.slots) ? { slots: snapshot.slots } : {}),
              // Snapshot antigo não apaga ficha local mais nova
              // (ex.: poção que o player acabou de beber).
              characters: mergeSnapshotCharacters(
                current.characters,
                snapshot.characters,
              ),
              npcs: mergeSnapshotCharacters(current.npcs, snapshot.npcs),
              tab: snapshot.combatActive ? "combate" : current.tab,
            }));

            console.log("[Mesa P2P] combate sincronizado do Mestre");
          }
        }
          if (channel === "reliable" && typeof data === "object" && data !== null && "type" in data && (data.type === "skill-submitted" || data.type === "skill-decision")) {
            const message = data as SkillP2PMessage;

            if (message.type === "skill-submitted") {
              const state = usePlatis.getState();
              const character = state.characters[message.characterId];
              if (character) {
                state.patchCharacter(message.characterId, {
                  skills: [
                    ...character.skills.filter((skill) => skill.slot !== message.skill.slot),
                    message.skill,
                  ].sort((a, b) => a.slot - b.slot),
                });
              }
            }

            if (message.type === "skill-decision") {
              usePlatis.getState().masterSkill(
                message.characterId,
                message.skillId,
                message.action,
                message.edit,
              );
            }
          }

        // Movimento na arena vindo de um jogador: só o mestre aplica,
        // com autoridade (dono por NOME + limite de 5 casas, ver
        // store.ts). O snapshot de combate do mestre devolve o
        // resultado a todos. O nome declarado resolve para o id do
        // personagem — sem ele (ou com nome de outro), o movimento é
        // recusado.
        if (
          channel === "reliable" &&
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          data.type === "combat-move" &&
          role === "mestre"
        ) {
          const message = data as CombatMoveP2PMessage;
          const state = usePlatis.getState();
          if (
            typeof message.characterId === "string" &&
            state.characters[message.characterId] &&
            isAuthorizedCombatMove(
              state.characters,
              message.playerName,
              message.characterId,
            ) &&
            typeof message.x === "number" &&
            typeof message.y === "number"
          ) {
            state.moveCombatParticipant(message.characterId, message.x, message.y);
          }
        }

        // Negociações (presente/troca de itens) vindas de outro
        // aparelho: proposta nova, aceite, recusa ou cancelamento.
        if (
          channel === "reliable" &&
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          typeof data.type === "string" &&
          data.type.startsWith("trade-")
        ) {
          usePlatis.getState().receiveTradeMessage(data as TradeP2PMessage);
        }

        if (channel === "reliable" && typeof data === "object" && data !== null && "type" in data) {
          const message = data as { type: string; quests?: import("@/lib/store").Quest[]; platisDate?: unknown; questId?: string; characterId?: string; accept?: boolean };
          if (message.type === "quests-sync" && role !== "mestre" && Array.isArray(message.quests)) {
            syncQuests(message.quests);
          }
          if (message.type === "calendar-sync" && role !== "mestre") {
            syncPlatisDate(message.platisDate as never);
          }
          if (message.type === "quest-response" && role === "mestre" && message.questId && message.characterId && typeof message.accept === "boolean") {
            usePlatis.getState().respondToQuest(message.questId, message.characterId, message.accept);
          }
        }

        console.log("[Mesa P2P] mensagem:", from, channel, data);
        if (
          channel === "state" &&
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          data.type === "master-character-patch"
        ) {
          const message = data as { type: "master-character-patch"; characterId: string; patch: Partial<Character> };
          if (message.characterId === usePlatis.getState().selfId) {
            patchCharacter(message.characterId, message.patch);
          }
        }

        if (
          channel === "state" &&
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          data.type === "character" &&
          "character" in data
        ) {
          const message = data as { type: "character"; character: Character };

          // Cópia mais antiga que a local é recusada na loja: uma
          // ficha reenviada ao reconectar não apaga alteração mais
          // nova (ex.: item entregue pelo mestre).
          usePlatis.getState().receiveRemoteCharacter(message.character);

          setRemoteCharacters((current) => ({
            ...current,
            [from]: message.character,
          }));
        }

        // Chat da mesa: aceita nos dois canais (clientes antigos
        // mandavam pelo "state"); o envio novo vai pelo confiável,
        // para a mensagem não sumir em silêncio.
        if ((channel === "state" || channel === "reliable") && typeof data === "object" && data !== null && "type" in data && "text" in data) {
          const message = data as { type: string; text: string; from?: string };
          if (message.type === "chat") {
            usePlatis.getState().sendChat(message.text, message.from);
          }
        }

        if (channel === "reliable" && typeof data === "object" && data !== null && "type" in data && "character" in data) {
          const message = data as { type: string; character: Character };
          if (message.type === "character") {
            setRemoteCharacters((current) => ({ ...current, [from]: message.character }));
            usePlatis.getState().receiveRemoteCharacter(message.character);
          }
        }
      },
    });

    p2pRef.current = room;
    void room.join();

    return () => {
      room.close();

      p2pRef.current = null;
    };
  }, [selfId, ch?.name, role]);
    // Ficha do próprio player: qualquer mudança local (poção,
    // equipar, gastar ponto, mudar de raça etc.) vai pelo canal
    // confiável na hora. Antes ela só saía ao conectar, então o
    // mestre continuava vendo o HP antigo depois da poção. Se o
    // canal de um peer ainda não abriu, o onPeerReady envia a
    // versão atual quando ele ficar pronto.
    useEffect(() => {
      if (!selfId || role === "mestre") return;
      let previous = characterSyncFingerprint(
        usePlatis.getState().characters[selfId],
      );
      return usePlatis.subscribe((state) => {
        const next = nextOwnCharacterToPublish(previous, state);
        if (!next) return;
        previous = next.fingerprint;
        const room = p2pRef.current;
        if (!room) return;
        for (const peer of room.peerList()) {
          room.send({ type: "character", character: next.character }, peer.id);
        }
      });
    }, [selfId, role]);
    useEffect(() => {
      const handleSkillSubmitted = (event: Event) => {
        const customEvent = event as CustomEvent<SkillP2PMessage>;
        if (customEvent.detail.type !== "skill-submitted") return;
        p2pRef.current?.send(customEvent.detail);
      };

      window.addEventListener("platis-skill-submitted", handleSkillSubmitted);
      return () => {
        window.removeEventListener("platis-skill-submitted", handleSkillSubmitted);
      };
    }, []);
    useEffect(() => {
      const handleCombatMove = (event: Event) => {
        const customEvent = event as CustomEvent<CombatMoveP2PMessage>;
        if (customEvent.detail.type !== "combat-move") return;
        // O mestre aplica o movimento localmente; o snapshot de combate
        // dele sincroniza todo mundo. Só o jogador precisa avisar.
        if (role === "mestre") return;
        p2pRef.current?.send(customEvent.detail);
      };

      window.addEventListener("platis-combat-move", handleCombatMove);
      return () => {
        window.removeEventListener("platis-combat-move", handleCombatMove);
      };
    }, [role]);
    useEffect(() => {
      // Negociações (presente/troca): o painel dispara `platis-trade`
      // e aqui a mensagem sai pelo canal confiável para os outros
      // aparelhos. Sem este ouvinte a proposta nunca saía daqui e a
      // entrega simplesmente não acontecia. Se nenhum canal estiver
      // aberto, a mensagem fica na fila até um peer ficar pronto.
      const handleTrade = (event: Event) => {
        const customEvent = event as CustomEvent<TradeP2PMessage>;
        const message = customEvent.detail;
        if (!message || typeof message.type !== "string") return;
        const sent = p2pRef.current?.send(message) ?? 0;
        if (sent === 0) pendingTradeMessagesRef.current.push(message);
      };

      window.addEventListener("platis-trade", handleTrade);
      return () => {
        window.removeEventListener("platis-trade", handleTrade);
      };
    }, []);
    useEffect(() => {
      if (role !== "mestre") return;

      const handleSkillDecision = (event: Event) => {
        const customEvent = event as CustomEvent<SkillP2PMessage>;
        if (customEvent.detail.type !== "skill-decision") return;

        const decision = customEvent.detail;
        usePlatis.getState().masterSkill(
          decision.characterId,
          decision.skillId,
          decision.action,
          decision.edit,
        );

        const targetPeerId = Object.entries(remoteCharacters).find(([, character]) => character.id === decision.characterId)?.[0];
        if (targetPeerId) {
          p2pRef.current?.send(decision, targetPeerId);
        }
      };

        window.addEventListener("platis-skill-decision", handleSkillDecision);
        return () => {
          window.removeEventListener("platis-skill-decision", handleSkillDecision);
        };
      }, [role, remoteCharacters]);



  useEffect(() => {
    if (role !== "mestre" || !p2pRef.current) return;
    p2pRef.current.send({ type: "quests-sync", quests });
  }, [quests, role, p2pConnected]);

  useEffect(() => {
    if (role !== "mestre" || !p2pRef.current) return;
    p2pRef.current.send({ type: "calendar-sync", platisDate });
  }, [platisDate, role, p2pConnected]);

  useEffect(() => {
    if (role !== "mestre" || !p2pConnected || !p2pRef.current) return;

    let previous = "";

    const publishCombat = (state: ReturnType<typeof usePlatis.getState>) => {
      const slotIds = state.slots.filter((id): id is string => Boolean(id));
      const ids = new Set([
        ...state.combatParticipants,
        ...state.combatOrder,
        ...state.combatXpParticipants,
        ...state.combatNpcIds,
        ...Object.keys(state.combatEnemies),
        ...slotIds,
        ...(state.attackerId ? [state.attackerId] : []),
        ...(state.defenderId ? [state.defenderId] : []),
      ]);

      const snapshot = {
        combatActive: state.combatActive,
        combatMode: state.combatMode,
        combatParticipants: state.combatParticipants,
        combatXpParticipants: state.combatXpParticipants,
        combatNpcIds: state.combatNpcIds,
        combatPositions: state.combatPositions,
        combatMovement: state.combatMovement,
        combatAirborne: state.combatAirborne,
        allowBossEscape: state.allowBossEscape,
        attackerId: state.attackerId,
        defenderId: state.defenderId,
        combatEnemies: state.combatEnemies,
        combatStatusEffects: state.combatStatusEffects,
        combatPassiveState: state.combatPassiveState,
        combatArena: state.combatArena,
        worldBossCombat: state.worldBossCombat,
        worldBossId: state.worldBossId,
        combatOrder: state.combatOrder,
        combatTurnIndex: state.combatTurnIndex,
        combatRound: state.combatRound,
        combatLog: state.combatLog,
        lastRoll: state.lastRoll,
        pendingCounter: state.pendingCounter,
        combatXpAward: state.combatXpAward,
        slots: state.slots,
        characters: Object.fromEntries(
          [...ids].filter(id => state.characters[id]).map(id => [id, state.characters[id]])
        ),
        npcs: Object.fromEntries(
          [...ids].filter(id => state.npcs[id]).map(id => [id, state.npcs[id]])
        ),
      };

      const serialized = JSON.stringify(snapshot);
      if (serialized === previous) return;

      const sent = p2pRef.current?.send({
        type: "combat-sync",
        snapshot,
      }) ?? 0;
      // Só marca como enviado se saiu para alguém (ou se não há
      // peer nenhum — ao conectar, o onPeerReady manda um snapshot
      // novo). Canal fechado com peer presente: mantém o snapshot
      // pendente para a próxima mudança tentar de novo, em vez de
      // descartar a entrega em silêncio.
      if (sent > 0 || (p2pRef.current?.peerList().length ?? 0) === 0) {
        previous = serialized;
      }
    };

    publishCombat(usePlatis.getState());

    const unsubscribe = usePlatis.subscribe(state => {
      publishCombat(state);
    });

    return unsubscribe;
  }, [role, p2pConnected]);

  const slots = usePlatis((s) => s.slots);
  const characters = usePlatis((s) => s.characters);

  useEffect(() => {
    if (role !== "mestre" || !ch || !p2pRef.current) return;

    // Ficha inteira (inclui inventário) vai pelo canal confiável:
    // no canal "state" (sem retransmissão) um pacote perdido fazia
    // a entrega do mestre demorar ou nunca chegar.
    p2pRef.current.send({
      type: "character",
      character: ch,

    });

    for (const slotId of slots) {
      if (!slotId || slotId === ch.id) continue;
      const character = characters[slotId];
      if (!character) continue;

      p2pRef.current.send({
        type: "character",
        character,
      });
    }
  }, [ch, role, slots, characters]);

  if (!ch) return null;

  return (
    <>
    <MesaShell
      sidebar={
        <div className="space-y-3">
          <CharacterCard character={ch} />
          <Button variant="ghost" className="w-full text-muted" onClick={() => nav({ to: "/" })}>
            Sair para o átrio
          </Button>
        </div>
      }
    >
      {tab === "personagem" && (
        <div className="space-y-4">
          <div className="lg:hidden">
            <CharacterCard character={ch} />
          </div>
          <RaceChangeButtons />
        </div>
      )}
      {tab === "personagem" && (
        <div className="panel hidden p-6 lg:block">
          <h2 className="font-display text-3xl">{ch.name}</h2>
          <p className="mt-2 max-w-prose text-sm text-muted">
            Card à direita. A afinidade pinta o retrato. Distribua pontos na aba Inventário, envie habilidades
            para o Mestre e ande o mapa em quatro direções.
          </p>
        </div>
      )}
      {tab === "mapa" && (continentId ? <ContinentGrid /> : <WorldMap />)}
      {tab === "combate" && <CombatPanel />}
      {tab === "habilidades" && <SkillPanel />}
      {tab === "inventario" && <InventoryPanel />}
      {tab === "mundo" && <WorldPanel />}
      <details className="panel mt-4 w-fit border border-line px-4 py-2">
        <summary className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <span
            className="size-2 rounded-full"
            style={{ background: p2pConnected ? "#6d8560" : "#b08a3e" }}
          />
          {p2pConnected ? "Conectado" : "Conectando…"}
          {p2pPeers.length > 0 && <span>· {p2pPeers.length} na mesa</span>}
        </summary>
        <div className="space-y-2 pt-3">
        <p className="font-bold">P2P: {p2pConnected ? "CONECTADO" : "CONECTANDO..."}</p>
        <p className="text-sm text-muted">Peers encontrados: {p2pPeers.length}</p>
        <p className="text-sm text-muted">Canais reliable prontos: {peerReadyCount}</p>
        <p className="text-sm text-muted">Envios de personagem: {characterSendCount}</p>
  <p className="text-sm text-muted">Personagens recebidos: {Object.keys(remoteCharacters).length}</p>
        <p className="text-xs text-muted">
          IDs: {Object.keys(remoteCharacters).join(", ") || "nenhum"}
        </p>
        {p2pPeers.map((peer) => (
          <div key={peer.id} className="text-sm">
            {peer.name || peer.id} — {peer.role} — {peer.connectionState}
          </div>
        ))}
        </div>
      </details>
      {role === "jogador" && (
        <section className="panel space-y-4 border border-line p-4">
          <div>
            <h2 className="font-display text-2xl">Missões disponíveis</h2>
            <p className="text-sm text-muted">
              Leia os objetivos e escolha se deseja participar. Sua resposta será enviada ao Mestre.
            </p>
          </div>
          {quests.filter((quest) => quest.status === "publicada").length === 0 ? (
            <p className="text-sm text-muted">Nenhuma missão publicada no momento.</p>
          ) : quests.filter((quest) => quest.status === "publicada").map((quest) => {
            const participation = quest.participations.find((p) => p.characterId === selfId);
            return (
              <article key={quest.id} className="space-y-3 rounded-lg border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{quest.title}</h3>
                  <span className="text-xs text-muted">Dificuldade: {quest.difficulty}</span>
                </div>
                <p className="text-sm">{quest.description}</p>
                <p className="text-sm"><strong>Objetivo:</strong> {quest.objective}</p>
                <div className="rounded-md bg-panel p-3 text-sm">
                  <p className="font-medium">Recompensas por personagem</p>
                  <p className="text-muted">
                    XP: {quest.reward.xp ?? 0} · XP de Brasão: {quest.reward.brasao ?? 0}
                  </p>
                  <p className="text-muted">
                    Bronze: {quest.reward.bronze ?? 0} · Prata: {quest.reward.silver ?? 0} · Ouro: {quest.reward.gold ?? 0} · Platina: {quest.reward.platinum ?? 0}
                  </p>
                </div>
                {participation ? (
                  <p className="text-sm font-medium">
                    {participation.status === "aceita"
                      ? "Você aceitou esta missão."
                      : participation.status === "recusada"
                        ? "Você recusou esta missão."
                        : "Esta missão já foi concluída por você."}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => {
                        if (!selfId) return;
                        usePlatis.getState().respondToQuest(quest.id, selfId, true);
                        p2pRef.current?.send({
                          type: "quest-response",
                          questId: quest.id,
                          characterId: selfId,
                          accept: true,
                        }, p2pPeers.find((peer) => peer.role === "mestre")?.id);
                      }}
                    >
                      Aceitar missão
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        if (!selfId) return;
                        usePlatis.getState().respondToQuest(quest.id, selfId, false);
                        p2pRef.current?.send({
                          type: "quest-response",
                          questId: quest.id,
                          characterId: selfId,
                          accept: false,
                        }, p2pPeers.find((peer) => peer.role === "mestre")?.id);
                      }}
                    >
                      Recusar missão
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
      <CtePanel />

      {(tab === "mesa" || tab === "config-combate") && (
        <div className="space-y-4">
          {role === "mestre" && (
          <MasterPanel
            p2pPeers={p2pPeers}
            remoteCharacters={remoteCharacters}
            onKickPeer={(peerId) => p2pRef.current?.kick(peerId)}
            initialSection={tab === "config-combate" ? "combate" : undefined}
            onPatchRemoteCharacter={(characterId, patch) => {
              patchCharacter(characterId, patch);
              const targetPeerId = Object.entries(remoteCharacters).find(([, character]) => character.id === characterId)?.[0];
              if (targetPeerId) {
                p2pRef.current?.send({ type: "master-character-patch", characterId, patch }, targetPeerId);
              }
            }}
          />
        )}
        </div>
      )}
    </MesaShell>
    <ChatBubble
      onSend={(text) => {
        p2pRef.current?.send({ type: "chat", text, from: ch.name });
      }}
    />
    </>
  );
}
