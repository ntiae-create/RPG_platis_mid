/**
 * Mapa de Exploração 2D (visto de cima, SVG).
 *
 * Substitui o Canvas Three.js (`@react-three/fiber` + câmera
 * ortográfica). A versão 3D desenhava a cidade como caixas aleatórias
 * num grid — ruas eram só os vãos a cada 5 unidades, sem praça, sem
 * bairros e sem nada com nome. Esta versão desenha o mesmo passeio
 * (centrado no personagem, WASD/setas ou D-pad para andar, outros
 * jogadores por perto), mas com cidades coerentes: o traçado de cada
 * cidade vem de `src/lib/exploration-city.ts` (seed do id da cidade),
 * com muralha, avenidas, praça, bairros e ruas com nome — e fora das
 * cidades aparece o terreno do bioma do continente.
 *
 * Desenho das ruas (v2): as vias têm hierarquia e são curvas — avenida
 * larga com calçada e linha central tracejada, rua média com calçada
 * fina, viela estreita sem linha central. O chão da cidade cobre o grid
 * de ruas a cada 5 células dentro do raio urbano (o grid só aparece
 * fora, bem suave, como fundo). Os prédios ficam ao longo das ruas,
 * voltados para elas, com telhado, cumeeira e porta para a via.
 *
 * O Globo 3D (`world-globe.tsx`) não foi tocado e continua usando
 * Three.js.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { usePlatis } from "@/lib/store";
import { isSpecialRita } from "@/lib/special-characters/rita-summon";
import {
  CONTINENT_BY_ID,
  WORLD_CITIES,
} from "@/data/world";
import {
  ROOF_COLORS,
  cityAtPoint,
  cityKindIcon,
  cityKindLabel,
  generateCityLayout,
  getExplorationPalette,
  globalStreets,
  hubLayouts,
  terrainFeatures,
} from "@/lib/exploration-city";
import type { CityLayout } from "@/lib/exploration-city";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

/** Pixels por célula em cada nível de zoom. */
const CELL_PX = [13, 20, 30];
const ZOOM_DEFAULT = 1;

const PLAYER_NEAR = 18;

function wallArcPath(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
): string {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function labelStyle(fontSize: number): CSSProperties {
  return {
    fontSize,
    fontWeight: 600,
    fill: "#ece8dc",
    stroke: "rgba(0,0,0,0.8)",
    strokeWidth: 0.28,
    paintOrder: "stroke",
    textAnchor: "middle",
    pointerEvents: "none",
    userSelect: "none",
  };
}

/**
 * Converte uma polilinha em caminho suave (Catmull-Rom -> Bézier).
 * É o que faz a rua parecer curva de verdade, não uma sequência de
 * retas. `closed` fecha o caminho (anel).
 */
function smoothPath(
  points: Array<{ x: number; y: number }>,
  closed = false,
): string {
  if (points.length < 2) return "";
  const f = (n: number) => n.toFixed(2);
  if (points.length === 2) {
    const a = points[0] as { x: number; y: number };
    const b = points[1] as { x: number; y: number };
    return `M ${f(a.x)} ${f(a.y)} L ${f(b.x)} ${f(b.y)}`;
  }
  if (closed) {
    const n = points.length;
    let d = `M ${f(points[0]?.x ?? 0)} ${f(points[0]?.y ?? 0)}`;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n] as { x: number; y: number };
      const p1 = points[i] as { x: number; y: number };
      const p2 = points[(i + 1) % n] as { x: number; y: number };
      const p3 = points[(i + 2) % n] as { x: number; y: number };
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
    }
    return d + " Z";
  }
  let d = `M ${f(points[0]?.x ?? 0)} ${f(points[0]?.y ?? 0)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)] as { x: number; y: number };
    const p1 = points[i] as { x: number; y: number };
    const p2 = points[i + 1] as { x: number; y: number };
    const p3 = points[Math.min(points.length - 1, i + 2)] as {
      x: number;
      y: number;
    };
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
  }
  return d;
}

export function ExplorationMap() {
  const selfId = usePlatis((s) => s.selfId);
  const characters = usePlatis((s) => s.characters);
  const continentId = usePlatis((s) => s.continentId);
  const layer = usePlatis((s) => s.layer);
  const moveSelf = usePlatis((s) => s.moveSelf);

  const self = selfId ? characters[selfId] : undefined;
  const continent = continentId ? CONTINENT_BY_ID[continentId] : null;
  const palette = getExplorationPalette(
    continent?.biome ?? "",
    continent?.affinity,
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 680, h: 440 });
  const [zoom, setZoom] = useState(ZOOM_DEFAULT);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () =>
      setSize({ w: el.clientWidth || 680, h: el.clientHeight || 440 });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sem personagem, mostra o aglomerado da capital do continente.
  const worldX = self?.position.x ?? 1000;
  const worldY = self?.position.y ?? 1500;

  const cities = useMemo(
    () =>
      continentId
        ? WORLD_CITIES.filter((c) => c.continentId === continentId)
        : [],
    [continentId],
  );
  const layouts = useMemo(() => hubLayouts(cities), [cities]);
  const currentCity = useMemo(
    () => cityAtPoint(worldX, worldY, layouts),
    [worldX, worldY, layouts],
  );
  const selectedCity = useMemo(
    () =>
      selectedCityId
        ? cities.find((c) => c.id === selectedCityId) ?? null
        : null,
    [selectedCityId, cities],
  );
  const selectedLayout = useMemo(
    () =>
      selectedCity ? generateCityLayout(selectedCity) : null,
    [selectedCity],
  );

  const cellPx = CELL_PX[zoom] ?? CELL_PX[ZOOM_DEFAULT] ?? 20;
  const viewW = size.w / cellPx;
  const viewH = size.h / cellPx;
  const x0 = worldX - viewW / 2;
  const y0 = worldY - viewH / 2;
  const x1 = worldX + viewW / 2;
  const y1 = worldY + viewH / 2;

  const streets = useMemo(
    () =>
      globalStreets(Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)),
    [x0, y0, x1, y1],
  );
  const terrain = useMemo(
    () =>
      terrainFeatures(
        Math.floor(x0),
        Math.floor(y0),
        Math.ceil(x1),
        Math.ceil(y1),
        continent ? continent.x * 31 + continent.y : 7,
        layouts,
      ),
    [x0, y0, x1, y1, continent, layouts],
  );
  const visibleLayouts = useMemo(
    () =>
      layouts.filter(
        (l) =>
          l.cx + l.radius >= x0 &&
          l.cx - l.radius <= x1 &&
          l.cy + l.radius >= y0 &&
          l.cy - l.radius <= y1,
      ),
    [layouts, x0, y0, x1, y1],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "")
      )
        return;

      const key = e.key.toLowerCase();
      const directions: Record<string, [number, number]> = {
        w: [0, -1],
        arrowup: [0, -1],
        s: [0, 1],
        arrowdown: [0, 1],
        a: [-1, 0],
        arrowleft: [-1, 0],
        d: [1, 0],
        arrowright: [1, 0],
      };
      const direction = directions[key];
      if (!direction) return;
      e.preventDefault();
      moveSelf(direction[0], direction[1]);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moveSelf]);

  const otherPlayers = useMemo(
    () =>
      Object.values(characters).filter(
        (ch) =>
          // Rita é suporte temporário de batalha, não anda no mapa.
          !isSpecialRita(ch) &&
          ch.id !== selfId &&
          ch.position.continentId ===
            (self?.position.continentId ?? continentId) &&
          ch.position.layer === (self?.position.layer ?? layer) &&
          Math.abs(ch.position.x - worldX) <= PLAYER_NEAR &&
          Math.abs(ch.position.y - worldY) <= PLAYER_NEAR,
      ),
    [
      characters,
      selfId,
      self?.position.continentId,
      self?.position.layer,
      continentId,
      layer,
      worldX,
      worldY,
    ],
  );

  const zoomIn = () => setZoom((z) => Math.min(CELL_PX.length - 1, z + 1));
  const zoomOut = () => setZoom((z) => Math.max(0, z - 1));

  return (
    <div
      ref={containerRef}
      className="relative h-[min(72vh,680px)] min-h-[360px] w-full overflow-hidden rounded-xl border border-line bg-[#171816]"
      onWheel={(e) => {
        if (e.deltaY > 0) zoomOut();
        else if (e.deltaY < 0) zoomIn();
      }}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`${x0} ${y0} ${viewW} ${viewH}`}
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="Mapa de exploração 2D"
      >
        {/* Terreno */}
        <rect x={x0} y={y0} width={viewW} height={viewH} fill={palette.dark} />
        <rect x={x0} y={y0} width={viewW} height={viewH} fill={palette.base} opacity={0.55} />

        {/* Acidentes de terreno */}
        {terrain.map((f, i) => {
          if (f.kind === "trees") {
            return (
              <g key={`t${i}`} fill="#2f4a2c" opacity={0.9}>
                <circle cx={f.x - 0.4} cy={f.y - 0.3} r={f.r * 0.55} />
                <circle cx={f.x + 0.45} cy={f.y + 0.2} r={f.r * 0.5} />
                <circle cx={f.x} cy={f.y - 0.6} r={f.r * 0.45} />
              </g>
            );
          }
          if (f.kind === "rocks") {
            return (
              <circle key={`t${i}`} cx={f.x} cy={f.y} r={f.r} fill="#6a6a66" opacity={0.85} />
            );
          }
          if (f.kind === "bush") {
            return (
              <circle key={`t${i}`} cx={f.x} cy={f.y} r={f.r} fill="#3d5a34" opacity={0.8} />
            );
          }
          if (f.kind === "field") {
            return (
              <rect
                key={`t${i}`}
                x={f.x - f.r}
                y={f.y - f.r}
                width={f.r * 2}
                height={f.r * 2}
                fill={palette.light}
                opacity={0.5}
              />
            );
          }
          return (
            <ellipse key={`t${i}`} cx={f.x} cy={f.y} rx={f.r} ry={f.r * 0.7} fill="#2c4a58" opacity={0.85} />
          );
        })}

        {/* Ruas do grid global — só fundo, bem suave (o chão da cidade cobre elas dentro do raio urbano) */}
        {streets.map((s, i) => (
          <line
            key={`s${i}`}
            x1={s.x0}
            y1={s.y0}
            x2={s.x1}
            y2={s.y1}
            stroke="#4a4438"
            strokeWidth={0.45}
            opacity={0.3}
          />
        ))}

        {/* Cidades */}
        {visibleLayouts.map((layout) => (
          <CityLayer
            key={layout.cityId}
            layout={layout}
            selected={selectedCityId === layout.cityId}
            onSelect={() => setSelectedCityId(layout.cityId)}
          />
        ))}

        {/* Outros jogadores */}
        {otherPlayers.map((ch, idx) => {
          // Nome não fica em cima do nome de quem está junto:
          // quem está perto de outro token (ou de você) sobe uma linha.
          const near = [
            ...(self ? [{ x: worldX, y: worldY }] : []),
            ...otherPlayers.slice(0, idx).map((o) => o.position),
          ].filter(
            (o) => Math.abs(o.x - ch.position.x) < 6 && Math.abs(o.y - ch.position.y) < 2.2,
          ).length;
          return (
          <g key={ch.id} pointerEvents="none">
            <circle
              cx={ch.position.x}
              cy={ch.position.y}
              r={0.55}
              fill="#6b91b5"
              stroke="#0b0f14"
              strokeWidth={0.12}
            />
            <text x={ch.position.x} y={ch.position.y - 0.9 - near * 1.15} style={labelStyle(0.95)}>
              {ch.name}
            </text>
          </g>
          );
        })}

        {/* Você */}
        {self && (
          <g pointerEvents="none">
            <circle
              cx={worldX}
              cy={worldY}
              r={0.95}
              fill="none"
              stroke="#d4b56c"
              strokeWidth={0.18}
              opacity={0.8}
            />
            <circle
              cx={worldX}
              cy={worldY}
              r={0.55}
              fill="#d4b56c"
              stroke="#0b0f14"
              strokeWidth={0.12}
            />
            <text x={worldX} y={worldY - 1.2} style={{ ...labelStyle(1.05), fontWeight: 700 }}>
              {self.name}
            </text>
          </g>
        )}
      </svg>

      {/* HUD */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-white/10 bg-black/70 px-3 py-2 text-xs text-white">
        <div className="font-semibold">
          {self?.name ?? "Nenhum personagem selecionado"}
        </div>
        <div className="mt-1 text-white/70">
          {self
            ? `X ${worldX} · Y ${worldY} · Camada ${self.position.layer}`
            : "Selecione seu personagem para explorar"}
        </div>
        <div className="mt-1 text-white/70">
          {currentCity
            ? `📍 em ${currentCity.name} (${cityKindLabel(currentCity.kind)})`
            : continent
              ? `🗺️ ${continent.name} · ${continent.biome}`
              : ""}
        </div>
        <div className="mt-1 text-white/50">● você · ● jogadores</div>
      </div>

      {/* Ficha da cidade selecionada */}
      {selectedCity && selectedLayout && (
        <div className="absolute right-3 top-3 w-64 rounded-lg border border-white/10 bg-black/80 p-3 text-xs text-white shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold text-sm">
              {cityKindIcon(selectedCity.type)} {selectedCity.name}
            </div>
            <button
              type="button"
              aria-label="Fechar"
              className="rounded p-0.5 text-white/60 hover:bg-white/10 hover:text-white"
              onClick={() => setSelectedCityId(null)}
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-1 text-white/70">
            {cityKindLabel(selectedCity.type)}
            {selectedCity.population
              ? ` · ${formatNumber(selectedCity.population)} habitantes`
              : ""}
          </div>
          {selectedCity.description && (
            <p className="mt-2 text-white/80">{selectedCity.description}</p>
          )}
          <div className="mt-2 text-white/60">
            {selectedLayout.districts.length > 0 && (
              <div>Bairros: {selectedLayout.districts.map((d) => d.name).join(" · ")}</div>
            )}
            {selectedLayout.plaza && <div>{selectedLayout.plaza.name}</div>}
            {selectedLayout.walls && (
              <div>Muralha com {selectedLayout.walls.gates.length} portões</div>
            )}
            {selectedLayout.palisade && <div>Paliçada com portão</div>}
          </div>
        </div>
      )}

      {/* Zoom */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1">
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-11 border border-white/15 bg-black/70 text-white"
          aria-label="Aproximar"
          onClick={zoomIn}
        >
          <ZoomIn className="size-5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-11 border border-white/15 bg-black/70 text-white"
          aria-label="Afastar"
          onClick={zoomOut}
        >
          <ZoomOut className="size-5" />
        </Button>
      </div>

      {/* D-pad */}
      <div className="absolute bottom-3 right-[4.5rem] z-10 grid grid-cols-3 gap-1">
        <span />
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-11 border border-white/15 bg-black/70 text-white"
          aria-label="Norte"
          onClick={() => moveSelf(0, -1)}
        >
          <ArrowUp className="size-5" />
        </Button>
        <span />
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-11 border border-white/15 bg-black/70 text-white"
          aria-label="Oeste"
          onClick={() => moveSelf(-1, 0)}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-11 border border-white/15 bg-black/70 text-white"
          aria-label="Sul"
          onClick={() => moveSelf(0, 1)}
        >
          <ArrowDown className="size-5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-11 border border-white/15 bg-black/70 text-white"
          aria-label="Leste"
          onClick={() => moveSelf(1, 0)}
        >
          <ArrowRight className="size-5" />
        </Button>
      </div>

      <div className="pointer-events-none absolute bottom-28 left-3 rounded-lg bg-black/70 px-3 py-2 text-xs text-white/80 sm:bottom-3">
        <span className="sm:hidden">D-pad para andar · toque nos botões de zoom</span>
        <span className="hidden sm:inline">WASD / setas ou D-pad · mapa 2D · roda do mouse dá zoom</span>
      </div>

      {!self && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 p-5 text-center text-sm text-white">
          Selecione um personagem na mesa para começar a explorar.
        </div>
      )}
    </div>
  );
}

function CityLayer({
  layout,
  selected,
  onSelect,
}: {
  layout: CityLayout;
  selected: boolean;
  onSelect: () => void;
}) {
  const { cx, cy } = layout;
  const plaza = layout.plaza;
  const wallGap = 1.4; // metade da abertura do portão, em células
  const gapAngle = layout.walls
    ? Math.asin(Math.min(1, wallGap / layout.walls.r))
    : 0;
  // Portões nos 4 pontos cardeais (0°=leste, 90°=sul, 180°=oeste, 270°=norte).
  const arcRanges: Array<[number, number]> = layout.walls
    ? [
        [gapAngle, Math.PI / 2 - gapAngle],
        [Math.PI / 2 + gapAngle, Math.PI - gapAngle],
        [Math.PI + gapAngle, (3 * Math.PI) / 2 - gapAngle],
        [(3 * Math.PI) / 2 + gapAngle, Math.PI * 2 - gapAngle],
      ]
    : [];

  return (
    <g>
      {/* Área clicável da cidade */}
      <rect
        x={cx - layout.radius}
        y={cy - layout.radius}
        width={layout.radius * 2}
        height={layout.radius * 2}
        fill="transparent"
        style={{ cursor: "pointer" }}
        onClick={onSelect}
      >
        <title>{`${layout.name} — clique para ver a ficha`}</title>
      </rect>

      {/* Chão da cidade — cobre o grid global dentro do raio urbano */}
      {layout.kind === "outpost" && layout.palisade ? (
        <rect
          x={layout.palisade.x0 - 0.6}
          y={layout.palisade.y0 - 0.6}
          width={layout.palisade.x1 - layout.palisade.x0 + 1.2}
          height={layout.palisade.y1 - layout.palisade.y0 + 1.2}
          rx={0.8}
          fill="#2b2721"
          opacity={0.95}
          pointerEvents="none"
        />
      ) : (
        <circle
          cx={cx}
          cy={cy}
          r={layout.radius}
          fill="#2b2721"
          opacity={0.95}
          pointerEvents="none"
        />
      )}

      {/* Bairros */}
      {layout.districts.map((d) => (
        <g key={d.name} pointerEvents="none">
          <rect
            x={d.x - d.rx}
            y={d.y - d.ry}
            width={d.rx * 2}
            height={d.ry * 2}
            fill="none"
            stroke="#8a7a52"
            strokeWidth={0.14}
            strokeDasharray="0.7 0.5"
            opacity={0.7}
          />
          <text x={d.x} y={d.y} style={labelStyle(0.95)}>
            {d.name}
          </text>
        </g>
      ))}

      {/* Rótulo da rua em anel (capital) — o anel em si é desenhado como rua fechada abaixo */}
      {layout.rings.map((ring) => (
        <g key={ring.name} pointerEvents="none">
          <text x={cx} y={cy - ring.r - 0.4} style={labelStyle(0.8)}>
            {ring.name}
          </text>
        </g>
      ))}

      {/* Ruas com hierarquia: avenida (calçada + linha central), rua (calçada fina), viela (estreita) */}
      {layout.streets.map((s) => {
        const d = smoothPath(s.points, s.closed);
        if (!d) return null;
        if (s.kind === "avenue") {
          return (
            <g key={s.id} pointerEvents="none">
              {/* Calçada */}
              <path d={d} fill="none" stroke="#7d6f4d" strokeWidth={s.width + 0.5} strokeLinecap="round" opacity={0.9} />
              {/* Leito da avenida */}
              <path d={d} fill="none" stroke="#6b5f45" strokeWidth={s.width} strokeLinecap="round" opacity={0.95} />
              {/* Linha central tracejada */}
              <path d={d} fill="none" stroke="#d8cba0" strokeWidth={0.12} strokeDasharray="0.45 0.45" strokeLinecap="round" opacity={0.8} />
              {s.name && s.points.length >= 2 && (
                <text
                  x={(s.points[0]?.x ?? cx) + ((s.points[s.points.length - 1]?.x ?? cx) - (s.points[0]?.x ?? cx)) / 2}
                  y={(s.points[0]?.y ?? cy) + ((s.points[s.points.length - 1]?.y ?? cy) - (s.points[0]?.y ?? cy)) / 2 - 0.7}
                  style={labelStyle(0.75)}
                >
                  {s.name}
                </text>
              )}
            </g>
          );
        }
        if (s.kind === "street") {
          return (
            <g key={s.id} pointerEvents="none">
              {/* Calçada fina */}
              <path d={d} fill="none" stroke="#6a5f47" strokeWidth={s.width + 0.35} strokeLinecap="round" opacity={0.9} />
              {/* Leito da rua */}
              <path d={d} fill="none" stroke="#5a5040" strokeWidth={s.width} strokeLinecap="round" opacity={0.95} />
              {s.name && s.points.length >= 2 && (
                <text
                  x={(s.points[0]?.x ?? cx) + ((s.points[s.points.length - 1]?.x ?? cx) - (s.points[0]?.x ?? cx)) / 2}
                  y={(s.points[0]?.y ?? cy) + ((s.points[s.points.length - 1]?.y ?? cy) - (s.points[0]?.y ?? cy)) / 2 - 0.7}
                  style={labelStyle(0.75)}
                >
                  {s.name}
                </text>
              )}
            </g>
          );
        }
        return (
          <g key={s.id} pointerEvents="none">
            {/* Viela: traço estreito, sem linha central */}
            <path d={d} fill="none" stroke="#4c4636" strokeWidth={s.width} strokeLinecap="round" opacity={0.9} />
            {s.name && s.points.length >= 2 && (
              <text
                x={(s.points[0]?.x ?? cx) + ((s.points[s.points.length - 1]?.x ?? cx) - (s.points[0]?.x ?? cx)) / 2}
                y={(s.points[0]?.y ?? cy) + ((s.points[s.points.length - 1]?.y ?? cy) - (s.points[0]?.y ?? cy)) / 2 - 0.7}
                style={labelStyle(0.75)}
              >
                {s.name}
              </text>
            )}
          </g>
        );
      })}

      {/* Árvores ao longo das avenidas */}
      {layout.trees.map((t, i) => (
        <g key={`tree${i}`} pointerEvents="none">
          <circle cx={t.x} cy={t.y} r={t.r + 0.08} fill="#1d2f1b" opacity={0.9} />
          <circle cx={t.x} cy={t.y} r={t.r} fill="#2f4a2c" opacity={0.95} />
        </g>
      ))}

      {/* Praça / largo / pátio — espaço aberto pavimentado */}
      {plaza && (
        <g pointerEvents="none">
          <circle
            cx={plaza.x}
            cy={plaza.y}
            r={plaza.r}
            fill="#7a6a45"
            opacity={0.55}
            stroke="#8a7a52"
            strokeWidth={0.15}
          />
          {/* Pavimento: anel interno + raios */}
          <circle
            cx={plaza.x}
            cy={plaza.y}
            r={plaza.r * 0.62}
            fill="none"
            stroke="#8a7a52"
            strokeWidth={0.1}
            opacity={0.8}
          />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={plaza.x + Math.cos(a) * plaza.r * 0.62}
                y1={plaza.y + Math.sin(a) * plaza.r * 0.62}
                x2={plaza.x + Math.cos(a) * plaza.r * 0.95}
                y2={plaza.y + Math.sin(a) * plaza.r * 0.95}
                stroke="#6b5f45"
                strokeWidth={0.08}
                opacity={0.7}
              />
            );
          })}
          {/* Poço/fonte no centro */}
          <circle
            cx={plaza.x}
            cy={plaza.y}
            r={0.34}
            fill="#2c4a58"
            stroke="#7fa3b5"
            strokeWidth={0.1}
          />
          <text
            x={plaza.x}
            y={plaza.y + plaza.r + 1}
            style={labelStyle(0.85)}
          >
            {plaza.name}
          </text>
        </g>
      )}

      {/* Muralha (capital) */}
      {layout.walls && (
        <g pointerEvents="none">
          {arcRanges.map(([a0, a1], i) => (
            <path
              key={i}
              d={wallArcPath(cx, cy, layout.walls?.r ?? 12, a0, a1)}
              fill="none"
              stroke="#9a8a68"
              strokeWidth={0.7}
            />
          ))}
          {layout.walls.gates.map((g) => (
            <text key={g.label} x={g.x} y={g.y - 0.8} style={labelStyle(0.75)}>
              {g.label}
            </text>
          ))}
        </g>
      )}

      {/* Paliçada (posto avançado) */}
      {layout.palisade && (
        <g pointerEvents="none">
          <rect
            x={layout.palisade.x0}
            y={layout.palisade.y0}
            width={layout.palisade.x1 - layout.palisade.x0}
            height={layout.palisade.y1 - layout.palisade.y0}
            fill="none"
            stroke="#8a6f45"
            strokeWidth={0.6}
            strokeDasharray="0.9 0.25"
          />
          <text
            x={layout.palisade.gate.x}
            y={layout.palisade.gate.y + 1.1}
            style={labelStyle(0.75)}
          >
            {layout.palisade.gate.label}
          </text>
        </g>
      )}

      {/* Prédios — ao longo das ruas, voltados para elas (telhado, cumeeira e porta para a via) */}
      {layout.buildings.map((b, i) => (
        <g
          key={`${b.x}:${b.y}:${i}`}
          transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}
          pointerEvents="none"
        >
          {/* Parede */}
          <rect
            x={-b.w / 2}
            y={-b.d / 2}
            width={b.w}
            height={b.d}
            fill="#3a352c"
            stroke="#17150f"
            strokeWidth={0.08}
          />
          {/* Telhado */}
          <rect
            x={-b.w / 2 + 0.09}
            y={-b.d / 2 + 0.09}
            width={b.w - 0.18}
            height={b.d - 0.18}
            fill={ROOF_COLORS[b.roof] ?? "#625448"}
          />
          {/* Cumeeira */}
          <line
            x1={-b.w / 2 + 0.14}
            y1={0}
            x2={b.w / 2 - 0.14}
            y2={0}
            stroke="#17150f"
            strokeWidth={0.07}
            opacity={0.5}
          />
          {/* Porta — no lado da rua (local +y) */}
          <rect
            x={-0.11}
            y={b.d / 2 - 0.04}
            width={0.22}
            height={0.14}
            fill="#14110c"
          />
          {/* Toldo do mercado */}
          {b.kind === "market" && (
            <rect
              x={-b.w * 0.3}
              y={b.d / 2 - 0.08}
              width={b.w * 0.6}
              height={0.2}
              fill="#a08552"
              stroke="#17150f"
              strokeWidth={0.05}
            />
          )}
        </g>
      ))}

      {/* Nome da cidade */}
      <g
        style={{ cursor: "pointer" }}
        onClick={onSelect}
      >
        <text
          x={cx}
          y={cy - layout.radius - 1}
          style={{ ...labelStyle(1.6), fontWeight: 700 }}
        >
          {`${cityKindIcon(layout.kind)} ${layout.name}`}
        </text>
        {selected && (
          <circle
            cx={cx}
            cy={cy}
            r={layout.radius + 0.6}
            fill="none"
            stroke="#d4b56c"
            strokeWidth={0.25}
            strokeDasharray="1 0.6"
            pointerEvents="none"
          />
        )}
      </g>
    </g>
  );
}
