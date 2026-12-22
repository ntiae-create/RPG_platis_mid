/**
 * Arena 3D — tabuleiro de xadrez do combate (ideia do Jota, 21/12/2026).
 *
 * Mesma arena 16 x 12 e mesmas regras da vista 2D: este componente só
 * desenha. Posições, casas acesas e cliques vêm do CombatPanel, que
 * continua dono da mecânica (movimento pela loja, P2P, seleção).
 * Tocar numa peça seleciona; tocar numa casa move — igual aos chips
 * e ao grid 2D. Arrastar gira a câmera, pinça/roda dá zoom; toque
 * curto sem arrastar é clique (não conflita com o giro).
 *
 * Peça própria para todos: kits (Hilak, Ayles, Carrara, Randel,
 * Theo), Rita (só aparece quando invocada pelo Chamado Temporal —
 * quem decide é o CombatPanel, ela nunca entra em lista nenhuma),
 * Bosses mundiais grandes em 3 x 3 com zona de perigo, e personagem
 * comum com peça por raça/classe na cor do lado.
 *
 * Carregado sob demanda (React.lazy no CombatPanel): o three.js já é
 * dependência do dado 3D, mas este módulo só entra no bundle da tela
 * quando a vista 3D é aberta. Sem WebGL, o CombatPanel nem monta
 * isto e fica na vista 2D (mesma rede de segurança do dado).
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { ARENA_COLS, ARENA_MAP_AREAS, ARENA_ROWS } from "@/lib/combat-arena";
import type { ArenaPos } from "@/lib/combat-arena";

export type Arena3DToken = {
  id: string;
  name: string;
  isEnemy: boolean;
  isBoss: boolean;
  /** Chave da peça: kit (hilak/ayles/carrara/randel/theo), rita,
   *  id do boss, ou "comum" (raça/classe decidem o desenho). */
  piece: string;
  raceId: string | null;
  classId: string | null;
  affinityId: string | null;
  hpPct: number | null;
  /** 0 HP: peça caída/apagada, sem sumir da arena. */
  down: boolean;
  selected: boolean;
  airborne: boolean;
  pos: ArenaPos;
};

type Props = {
  tokens: Arena3DToken[];
  highlights: Map<string, "move" | "range" | "area">;
  onCellClick: (x: number, y: number) => void;
  onTokenClick: (id: string) => void;
  clickEnabled: boolean;
};

const AFFINITY_COLORS: Record<string, number> = {
  fogo: 0xd96c3f, agua: 0x4a7aa8, terra: 0x8a6b42, vento: 0x7fb5a3,
  luz: 0xd9b45c, trevas: 0x6b4a8a, fisico: 0xb54a3c, magico: 0x9a6bc9,
};

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.08, ...opts });
}
function mesh(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const m = new THREE.Mesh(geo, mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg);
const sph = (r: number) => new THREE.SphereGeometry(r, 16, 12);
const tor = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 24, arc);

/** Corpo base de peça de xadrez: base, tronco afunilado e cabeça. */
function chessBody(g: THREE.Group, body: number, accent: number, skin = 0xd9b48f) {
  g.add(mesh(cyl(0.34, 0.4, 0.12), accent, 0, 0.06, 0));
  g.add(mesh(cyl(0.16, 0.3, 0.62), body, 0, 0.43, 0));
  g.add(mesh(sph(0.19), skin, 0, 0.92, 0));
}

function ears(g: THREE.Group, color: number, big = 1) {
  for (const s of [-1, 1]) {
    const e = mesh(cone(0.07 * big, 0.26 * big), color, s * 0.13, 1.12, 0);
    e.rotation.z = -s * 0.35;
    g.add(e);
  }
}
function wings(g: THREE.Group, color: number, scale = 1) {
  for (const s of [-1, 1]) {
    const w = mesh(cone(0.16 * scale, 0.72 * scale, 4), color, s * 0.34 * scale, 0.78, -0.14);
    w.rotation.z = s * 1.15; w.scale.z = 0.25;
    g.add(w);
  }
}
function sword(g: THREE.Group, color = 0xc9ccd4, x = 0.3) {
  const blade = mesh(box(0.045, 0.62, 0.1), color, x, 0.72, 0.05, { metalness: 0.55, roughness: 0.35 });
  blade.rotation.z = -0.5;
  g.add(blade, mesh(box(0.2, 0.045, 0.12), 0xd9b45c, x - 0.13, 0.46, 0.05));
}
function staff(g: THREE.Group, color: number, orb: number) {
  g.add(mesh(cyl(0.03, 0.03, 1.15), color, 0.32, 0.62, 0));
  g.add(mesh(sph(0.11), orb, 0.32, 1.28, 0, { emissive: orb, emissiveIntensity: 0.55 }));
}

/** Peça de personagem (kit, Rita ou comum por raça/classe). */
function buildPiece(t: Arena3DToken): THREE.Group {
  const g = new THREE.Group();
  const side = t.isEnemy ? 0xb54a3c : 0x4a7aa8;
  const aff = AFFINITY_COLORS[t.affinityId ?? ""] ?? side;
  switch (t.piece) {
    case "hilak": {
      chessBody(g, 0x3a2018, 0xd96c3f);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const f = mesh(cone(0.07, 0.34), i % 2 ? 0xe07a3f : 0xd9b45c,
          Math.cos(a) * 0.15, 1.2, Math.sin(a) * 0.15, { emissive: 0xd96c3f, emissiveIntensity: 0.5 });
        f.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
        g.add(f);
      }
      sword(g, 0xe8a35c);
      break;
    }
    case "ayles": {
      chessBody(g, 0x2c4a44, 0x7fb5a3);
      wings(g, 0x9fd4c0, 0.9);
      const blade = mesh(cone(0.09, 0.85, 4), 0xbfe8d8, 0.34, 0.85, 0.05,
        { emissive: 0x7fb5a3, emissiveIntensity: 0.45 });
      blade.rotation.z = -0.9; blade.scale.z = 0.3;
      g.add(blade);
      break;
    }
    case "carrara": {
      chessBody(g, 0x241a33, 0x6b4a8a);
      ears(g, 0x3a2a4d, 1.25);
      const tail = mesh(tor(0.3, 0.045, Math.PI * 0.9), 0x3a2a4d, 0, 0.32, -0.3);
      tail.rotation.set(0.4, 0, 2.2);
      g.add(tail);
      sword(g, 0x8a7fd4);
      break;
    }
    case "randel": {
      chessBody(g, 0xe8e2d0, 0xd9b45c);
      ears(g, 0xd9b48f, 0.8);
      const halo = mesh(tor(0.2, 0.03), 0xd9b45c, 0, 1.32, 0,
        { emissive: 0xd9b45c, emissiveIntensity: 0.7 });
      halo.rotation.x = Math.PI / 2.4;
      g.add(halo);
      staff(g, 0x8a6b42, 0xf2d98c);
      break;
    }
    case "theo": {
      chessBody(g, 0x33302e, 0xb54a3c);
      // Marionete pendurada nos fios, ao lado dele.
      const m = new THREE.Group();
      m.position.set(0.52, 0.18, 0.1);
      m.add(mesh(cyl(0.08, 0.15, 0.34), 0x6b4a3a, 0, 0.3, 0));
      m.add(mesh(sph(0.1), 0xd9c9a8, 0, 0.58, 0));
      g.add(m);
      for (const dx of [-0.08, 0.08]) {
        const line = mesh(cyl(0.006, 0.006, 0.95, 4), 0xece8dc, 0.42 + dx, 0.95, 0.08);
        line.rotation.z = 0.18;
        g.add(line);
      }
      g.add(mesh(box(0.34, 0.035, 0.035), 0x8a6b42, 0.34, 1.42, 0.08));
      break;
    }
    case "rita": {
      chessBody(g, 0x27324d, 0xd9b45c, 0xe8dcc8);
      const hair = mesh(cone(0.24, 0.7), 0xb9c8e0, 0, 0.82, -0.08);
      g.add(hair);
      // Ampulheta na mão + relógio atrás.
      const hg = new THREE.Group(); hg.position.set(0.34, 0.78, 0.1);
      hg.add(mesh(cone(0.1, 0.18), 0xd9b45c, 0, 0.1, 0, { emissive: 0xd9b45c, emissiveIntensity: 0.4 }));
      const low = mesh(cone(0.1, 0.18), 0xd9b45c, 0, -0.1, 0, { emissive: 0xd9b45c, emissiveIntensity: 0.4 });
      low.rotation.x = Math.PI; hg.add(low);
      g.add(hg);
      const clock = mesh(tor(0.34, 0.035), 0xd9b45c, 0, 0.95, -0.3,
        { emissive: 0xd9b45c, emissiveIntensity: 0.35 });
      g.add(clock);
      break;
    }
    default: {
      // Comum: raça manda no corpo, classe no acessório, cor do lado na base.
      const race = t.raceId ?? "";
      const cls = t.classId ?? "";
      const skinByRace: Record<string, number> = {
        goblin: 0x7a9a52, orc: 0x5d7a45, "morto-vivo": 0xc9c4b0, lizard: 0x5d8a6b,
        aqua: 0x9fc4d4, demonio: 0xb56a5c, divino: 0xf0e6cc, vampiro: 0xe0d4cc,
        dragonoide: 0x8a5a4a, lupino: 0x8a7a68, oni: 0xc46a5a, gigante: 0xc9a87f,
      };
      chessBody(g, aff, side, skinByRace[race] ?? 0xd9b48f);
      if (["goblin", "elfo", "meio-elfo", "besta", "meio-besta", "lupino", "kitsune", "fae"].includes(race)) ears(g, skinByRace[race] ?? 0xd9b48f, race === "goblin" ? 1.4 : 1);
      if (race === "anao") g.add(mesh(box(0.3, 0.42, 0.12), 0x9a5a33, 0, 0.68, 0.14));
      if (race === "orc" || race === "oni" || race === "gigante") {
        for (const s of [-1, 1]) g.add(mesh(cone(0.035, 0.14), 0xece8dc, s * 0.08, 0.84, 0.16));
      }
      if (["dragonoide", "fae", "aqua", "quimera"].includes(race)) wings(g, aff, 0.85);
      if (race === "vampiro" || race === "umbral") {
        const cape = mesh(cone(0.34, 0.85), 0x1c1426, 0, 0.5, -0.12);
        g.add(cape);
      }
      if (race === "kitsune") {
        for (let i = -1; i <= 1; i += 1) {
          const tail = mesh(cone(0.09, 0.55), 0xe8e2d0, i * 0.16, 0.42, -0.3);
          tail.rotation.x = -0.7; g.add(tail);
        }
      }
      if (/mago|cryomante|runomante|elementalista|feiticeiro|necromante|invocador|ilusionista|oraculo|xama|alquimista/.test(cls)) {
        g.add(mesh(cone(0.26, 0.5), aff, 0, 1.28, 0));
        staff(g, 0x5a4632, aff);
      } else if (/clerigo|bardo|buffer|druida/.test(cls)) {
        staff(g, 0x8a6b42, 0xf2d98c);
      } else if (/arqueiro|cacador|batedor|armadilheiro/.test(cls)) {
        const bow = mesh(tor(0.34, 0.03, Math.PI * 1.1), 0x8a6b42, 0.32, 0.72, 0.05);
        bow.rotation.z = -0.6; g.add(bow);
      } else if (/assassino|ladino|ronin|espadachim|duelista|dancarino/.test(cls)) {
        sword(g);
        g.add(mesh(cone(0.23, 0.42), 0x2c2c34, 0, 1.12, -0.03));
      } else if (/tank|cavaleiro|gladiador|lanceiro|guerreiro|barbaro/.test(cls)) {
        sword(g);
        g.add(mesh(box(0.07, 0.5, 0.36), side, -0.32, 0.55, 0.05, { metalness: 0.35 }));
      } else if (/monge|bufao/.test(cls)) {
        g.add(mesh(tor(0.2, 0.035), aff, 0, 1.1, 0));
      } else {
        sword(g, 0xc9ccd4);
      }
    }
  }
  return g;
}

/** Boss mundial: grande, ocupando 3 x 3 casas no desenho. */
function buildBoss(t: Arena3DToken): THREE.Group {
  const g = new THREE.Group();
  const id = t.piece;
  g.add(mesh(cyl(1.25, 1.4, 0.16, 24), 0x2a1410, 0, 0.08, 0));
  if (id.includes("tsuchigumo")) {
    g.add(mesh(sph(0.85), 0x241d1a, 0, 0.95, -0.25));
    g.add(mesh(sph(0.5), 0x2e2420, 0, 0.8, 0.55));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) {
      const leg = mesh(cyl(0.05, 0.09, 1.7), 0x1c1614, s * 0.95, 0.55, 0.55 - i * 0.38);
      leg.rotation.z = s * 0.95; leg.rotation.y = (i - 1.5) * 0.3;
      g.add(leg);
    }
    for (let i = 0; i < 4; i += 1) {
      g.add(mesh(sph(0.07), 0xe8a33c, -0.24 + i * 0.16, 0.95, 0.98,
        { emissive: 0xe8a33c, emissiveIntensity: 0.9 }));
    }
  } else if (id.includes("camazotz")) {
    chessBody(g, 0x2c2030, 0xb54a3c, 0x6b5a52);
    g.scale.setScalar(1.9);
    ears(g, 0x2c2030, 1.6);
    wings(g, 0x3d2c42, 1.7);
  } else if (id.includes("wendigo")) {
    const body = mesh(cyl(0.3, 0.55, 1.9), 0x4a4238, 0, 1.1, 0);
    g.add(body, mesh(sph(0.34), 0xd8d2c2, 0, 2.3, 0));
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const antler = mesh(cyl(0.03, 0.05, 0.85 - i * 0.18), 0xc9bfa8,
          s * (0.32 + i * 0.14), 2.75 + i * 0.12, 0);
        antler.rotation.z = -s * (0.7 - i * 0.22);
        g.add(antler);
      }
      g.add(mesh(sph(0.06), 0xe07a6a, s * 0.13, 2.34, 0.3,
        { emissive: 0xe07a6a, emissiveIntensity: 0.9 }));
    }
  } else {
    // Ammit (e reserva): corpo de fera, cabeça longa, juba.
    g.add(mesh(box(1.1, 0.85, 1.9), 0x4a5a3a, 0, 0.75, -0.1));
    g.add(mesh(box(0.55, 0.45, 1.05), 0x5d6b45, 0, 0.95, 1.15));
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 6 - 0.5) * 1.6;
      g.add(mesh(cone(0.13, 0.55), 0x8a6b42, Math.sin(a) * 0.55, 1.35, 0.55 - Math.abs(a) * 0.2));
    }
    for (const s of [-1, 1]) {
      g.add(mesh(sph(0.08), 0xe8a33c, s * 0.2, 1.12, 1.35,
        { emissive: 0xe8a33c, emissiveIntensity: 0.8 }));
      for (const zz of [-0.65, 0.55]) g.add(mesh(cyl(0.13, 0.16, 0.6), 0x3d4a30, s * 0.42, 0.3, zz));
    }
  }
  return g;
}

/** Rótulo flutuante: nome + barrinha de HP (mesma leitura da vista 2D). */
function makeLabel(t: Arena3DToken): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 84;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgba(18,16,12,0.72)";
  ctx.beginPath(); ctx.roundRect(28, 6, 200, 44, 8); ctx.fill();
  ctx.font = `bold ${t.isBoss ? 30 : 27}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = t.down ? "#8a8578" : t.isBoss ? "#e8a294" : "#ece8dc";
  const name = t.name.length > 14 ? `${t.name.slice(0, 13)}…` : t.name;
  ctx.fillText(name, 128, 38);
  if (t.hpPct != null) {
    ctx.fillStyle = "rgba(18,16,12,0.8)";
    ctx.fillRect(58, 56, 140, 12);
    ctx.fillStyle = t.down ? "#5c574c" : "#b54a3c";
    ctx.fillRect(60, 58, 136 * Math.max(0, Math.min(1, t.hpPct)), 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(t.isBoss ? 2.7 : 1.95, t.isBoss ? 0.88 : 0.64, 1);
  sprite.renderOrder = 20;
  return sprite;
}

const cellToWorld = (x: number, y: number) => ({
  wx: x - ARENA_COLS / 2 + 0.5,
  wz: y - ARENA_ROWS / 2 + 0.5,
});

export default function Arena3D({ tokens, highlights, onCellClick, onTokenClick, clickEnabled }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ tokens, highlights, onCellClick, onTokenClick, clickEnabled });
  stateRef.current = { tokens, highlights, onCellClick, onTokenClick, clickEnabled };
  const camRef = useRef({ azimuth: 0, polar: 0.98, dist: 15 });
  const rebuildRef = useRef<(() => void) | null>(null);

  // Reconstrói peças/casas acesas quando a mesa muda (câmera fica).
  useEffect(() => { rebuildRef.current?.(); }, [tokens, highlights]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x171310);
    scene.fog = new THREE.Fog(0x171310, 26, 44);
    const camera = new THREE.PerspectiveCamera(46, 4 / 3, 0.1, 80);
    scene.add(new THREE.HemisphereLight(0xf2e6cc, 0x2a2018, 0.95));
    const sun = new THREE.DirectionalLight(0xffe8c0, 1.9);
    sun.position.set(7, 13, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
    scene.add(sun);

    // Tabuleiro: casas alternadas em relevo leve (instanciado).
    const tileGeo = box(0.96, 0.1, 0.96);
    const tiles = new THREE.InstancedMesh(tileGeo, mat(0xffffff), ARENA_COLS * ARENA_ROWS);
    tiles.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const dark = new THREE.Color(0x3a2f26);
    const light = new THREE.Color(0x584a38);
    let ti = 0;
    for (let y = 0; y < ARENA_ROWS; y += 1) {
      for (let x = 0; x < ARENA_COLS; x += 1) {
        const { wx, wz } = cellToWorld(x, y);
        m4.makeTranslation(wx, -0.05, wz);
        tiles.setMatrixAt(ti, m4);
        tiles.setColorAt(ti, (x + y) % 2 ? dark : light);
        ti += 1;
      }
    }
    scene.add(tiles);
    // Moldura do tabuleiro.
    const frame = mesh(box(ARENA_COLS + 0.7, 0.16, ARENA_ROWS + 0.7), 0x241a12, 0, -0.14, 0);
    frame.receiveShadow = true;
    scene.add(frame);
    // Tons das áreas nomeadas (só cenário, igual à vista 2D, sem nome).
    for (const area of ARENA_MAP_AREAS) {
      const tint = new THREE.Mesh(
        new THREE.PlaneGeometry(area.w, area.h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(area.labelColor), transparent: true, opacity: 0.1, depthWrite: false }),
      );
      tint.rotation.x = -Math.PI / 2;
      tint.position.set(area.x + area.w / 2 - ARENA_COLS / 2, 0.012, area.y + area.h / 2 - ARENA_ROWS / 2);
      scene.add(tint);
    }

    const dynamic = new THREE.Group();
    scene.add(dynamic);
    const pickables: THREE.Object3D[] = [];

    const rebuild = () => {
      const { tokens: toks, highlights: hl } = stateRef.current;
      dynamic.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
          o.geometry?.dispose?.();
          const m = o.material as THREE.Material & { map?: THREE.Texture };
          m.map?.dispose?.();
          m.dispose?.();
        }
      });
      dynamic.clear();
      pickables.length = 0;
      // Casas acesas (movimento/alcance/área), mesmas cores da vista 2D.
      const hlColors = { move: 0x6d8560, range: 0xb08a3e, area: 0xb54a3c };
      for (const [key, kind] of hl) {
        const [x, y] = key.split(",").map(Number);
        const { wx, wz } = cellToWorld(x, y);
        const p = new THREE.Mesh(
          new THREE.PlaneGeometry(0.94, 0.94),
          new THREE.MeshBasicMaterial({ color: hlColors[kind], transparent: true, opacity: kind === "area" ? 0.6 : 0.5, depthWrite: false }),
        );
        p.rotation.x = -Math.PI / 2;
        p.position.set(wx, 0.02, wz);
        dynamic.add(p);
      }
      for (const t of toks) {
        const { wx, wz } = cellToWorld(t.pos.x, t.pos.y);
        if (t.isBoss) {
          // Zona de perigo avermelhada em volta do Boss (visual).
          const danger = new THREE.Mesh(
            new THREE.PlaneGeometry(5, 5),
            new THREE.MeshBasicMaterial({ color: 0xb54a3c, transparent: true, opacity: 0.16, depthWrite: false }),
          );
          danger.rotation.x = -Math.PI / 2;
          danger.position.set(wx, 0.015, wz);
          dynamic.add(danger);
        }
        const piece = t.isBoss ? buildBoss(t) : buildPiece(t);
        if (!t.isBoss) piece.scale.setScalar(1.28);
        piece.position.set(wx, t.airborne ? 0.85 : 0, wz);
        piece.rotation.y = t.isEnemy ? Math.PI : 0;
        if (t.down) {
          // Caído: deitado e apagado, continua visível na casa.
          piece.rotation.z = Math.PI / 2.15;
          piece.position.y = 0.22;
          piece.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              const m = o.material as THREE.MeshStandardMaterial;
              m.color.lerp(new THREE.Color(0x555049), 0.75);
              m.emissiveIntensity = 0;
            }
          });
        }
        if (t.selected) {
          const ring = new THREE.Mesh(
            tor(t.isBoss ? 1.55 : 0.48, 0.035),
            new THREE.MeshBasicMaterial({ color: 0xd9b45c }),
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.set(wx, 0.04, wz);
          dynamic.add(ring);
        }
        piece.traverse((o) => { o.userData.tokenId = t.id; });
        dynamic.add(piece);
        pickables.push(piece);
        const label = makeLabel(t);
        label.position.set(wx, (t.isBoss ? 3.1 : 2.0) + (t.airborne ? 0.85 : 0), wz);
        dynamic.add(label);
      }
    };
    rebuildRef.current = rebuild;
    rebuild();

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      // Celular em pé: afasta para o tabuleiro inteiro caber.
      if (w < h && camRef.current.dist < 16.5) camRef.current.dist = 16.5;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    const render = () => {
      raf = requestAnimationFrame(render);
      const { azimuth, polar, dist } = camRef.current;
      camera.position.set(
        Math.sin(azimuth) * Math.sin(polar) * dist,
        Math.cos(polar) * dist,
        Math.cos(azimuth) * Math.sin(polar) * dist,
      );
      camera.lookAt(0, 0, 0.4);
      renderer.render(scene, camera);
    };
    render();

    // Toque curto = selecionar/mover; arrastar = girar; pinça/roda = zoom.
    const el = renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt = 0; let downX = 0; let downY = 0; let moved = 0; let pinchDist = 0;
    const raycaster = new THREE.Raycaster();
    const pick = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const hitPiece = raycaster.intersectObjects(pickables, true)[0];
      if (hitPiece?.object.userData.tokenId) {
        stateRef.current.onTokenClick(hitPiece.object.userData.tokenId as string);
        return;
      }
      const hitTile = raycaster.intersectObject(tiles)[0];
      if (hitTile?.instanceId != null && stateRef.current.clickEnabled) {
        const x = hitTile.instanceId % ARENA_COLS;
        const y = Math.floor(hitTile.instanceId / ARENA_COLS);
        stateRef.current.onCellClick(x, y);
      }
    };
    const onDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { downAt = performance.now(); downX = e.clientX; downY = e.clientY; moved = 0; }
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x; const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) {
          camRef.current.dist = THREE.MathUtils.clamp(camRef.current.dist * (pinchDist / d), 9, 30);
        }
        pinchDist = d;
        moved += 10;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 7) {
        camRef.current.azimuth -= dx * 0.008;
        camRef.current.polar = THREE.MathUtils.clamp(camRef.current.polar - dy * 0.006, 0.35, 1.25);
      }
    };
    const onUp = (e: PointerEvent) => {
      const wasTap = pointers.size === 1 && moved <= 7 && performance.now() - downAt < 450;
      pointers.delete(e.pointerId);
      if (wasTap) pick(downX, downY);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camRef.current.dist = THREE.MathUtils.clamp(camRef.current.dist + e.deltaY * 0.02, 9, 30);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      rebuildRef.current = null;
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
          o.geometry?.dispose?.();
          const m = o.material as THREE.Material & { map?: THREE.Texture };
          m.map?.dispose?.();
          m.dispose?.();
        }
      });
      renderer.dispose();
      host.removeChild(el);
    };
    // Cena montada uma vez; dados entram por stateRef/rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label="Arena de combate 3D — arraste para girar, toque numa peça para selecionar e numa casa para mover"
      className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-line"
      style={{ backgroundColor: "#171310" }}
    />
  );
}
