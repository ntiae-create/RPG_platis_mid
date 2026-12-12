import { Canvas, useFrame } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { COMBAT_DICE } from "@/data/progression";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Sem WebGL, o Canvas derrubava a aba Combate inteira. Detecta antes. */
function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

/** Se o dado 3D falhar mesmo assim, cai para o dado 2D sem derrubar a aba. */
class DiceErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Dado 2D de reserva: polígono na paleta com o valor no centro. */
function Die2D({ sides, value, spinning }: { sides: number; value: number; spinning: boolean }) {
  return (
    <div className="relative flex h-full items-center justify-center">
      <div
        aria-hidden="true"
        className={`flex size-24 items-center justify-center border-2 ${spinning ? "animate-spin" : ""}`}
        style={{
          borderColor: "#b08a3e",
          background: "rgba(26,28,22,0.85)",
          clipPath:
            sides <= 6
              ? undefined
              : "polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)",
          borderRadius: sides <= 6 ? 12 : undefined,
        }}
      >
        <span className="font-display text-3xl tabular">{spinning ? "·" : value}</span>
      </div>
    </div>
  );
}

function DieMesh({ sides, spinning, value }: { sides: number; spinning: boolean; value: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const vel = useRef(new THREE.Vector3(5.2, 6.4, 3.8));
  useFrame((_, delta) => {
    const d = Math.min(delta, 0.1);
    const m = ref.current;
    if (!m) return;
    if (spinning) {
      m.rotation.x += vel.current.x * d;
      m.rotation.y += vel.current.y * d;
      m.rotation.z += vel.current.z * d;
    } else {
      const targetY = (value / Math.max(1, sides)) * Math.PI * 2;
      m.rotation.x += (0.35 - m.rotation.x) * Math.min(1, d * 5);
      m.rotation.y += (targetY - m.rotation.y) * Math.min(1, d * 5);
      m.rotation.z += (0.12 - m.rotation.z) * Math.min(1, d * 5);
    }
  });

  const geo = useMemo(() => {
    if (sides <= 4) return new THREE.TetrahedronGeometry(0.95);
    if (sides <= 6) return new THREE.BoxGeometry(1.15, 1.15, 1.15);
    if (sides <= 8) return new THREE.OctahedronGeometry(0.95);
    if (sides <= 12) return new THREE.DodecahedronGeometry(0.9);
    if (sides <= 20) return new THREE.IcosahedronGeometry(0.95);
    return new THREE.CylinderGeometry(0.7, 0.7, 0.45, 12);
  }, [sides]);

  return (
    <mesh ref={ref} geometry={geo} castShadow>
      <meshStandardMaterial color="#e8e0d0" roughness={0.28} metalness={0.18} />
    </mesh>
  );
}

export function DiceTray({
  last,
  onRoll,
}: {
  last: { sides: number; value: number; label: string } | null;
  onRoll: (sides: number) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [custom, setCustom] = useState("16");
  // No celular o dado nasce recolhido (a luta vem primeiro); desktop aberto.
  const [open, setOpen] = useState(false);
  useEffect(() => { setMounted(true); setWebgl(supportsWebGL()); }, []);
  useEffect(() => {
    if (!last) return;
    setSpinning(true);
    const t = window.setTimeout(() => setSpinning(false), 900);
    return () => window.clearTimeout(t);
  }, [last]);

  return (
    <div className="panel overflow-hidden rounded-xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between px-3 text-sm lg:hidden"
        aria-expanded={open}
      >
        <span className="font-display">Dados</span>
        <span className="text-muted">
          {last ? `${last.label}: ${last.value}` : "Toque para rolar"} {open ? "▴" : "▾"}
        </span>
      </button>
      <div className={open ? "" : "hidden lg:block"}>
      <div className="relative h-40 bg-bg lg:h-48">
        <img src="/felt.jpg" alt="" className="absolute inset-0 size-full object-cover opacity-50" />
        {mounted &&
          (webgl ? (
            <DiceErrorBoundary
              fallback={
                <Die2D sides={last?.sides ?? 20} value={last?.value ?? 1} spinning={spinning} />
              }
            >
              <Canvas camera={{ position: [0, 0, 3.2], fov: 40 }} dpr={[1, 2]} className="relative">
                <ambientLight intensity={0.55} />
                <directionalLight position={[3, 4, 2]} intensity={1.3} />
                <DieMesh sides={last?.sides ?? 20} spinning={spinning} value={last?.value ?? 1} />
              </Canvas>
            </DiceErrorBoundary>
          ) : (
            <Die2D sides={last?.sides ?? 20} value={last?.value ?? 1} spinning={spinning} />
          ))}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center">
          <div className="font-display text-4xl tabular">{spinning ? "· · ·" : (last?.value ?? "—")}</div>
          <div className="text-[11px] text-muted">{last?.label ?? "Toque um dado"}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 p-3">
        {COMBAT_DICE.map((d) => (
          <Button key={d} size="sm" variant="secondary" onClick={() => onRoll(d)}>
            D{d}
          </Button>
        ))}
        <Input
          className="h-9 w-20"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          aria-label="Dado personalizado"
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const n = Math.max(2, Math.min(1000, Number(custom) || 16));
            onRoll(n);
          }}
        >
          D?
        </Button>
      </div>
      </div>
    </div>
  );
}
