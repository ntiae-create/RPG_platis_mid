import { useState, type ReactNode } from "react";
import {
  Backpack,
  Dices,
  Ellipsis,
  Map,
  ScrollText,
  Settings2,
  Swords,
  UserRound,
  Users,
} from "lucide-react";
import type { MesaTab } from "@/lib/store";
import { usePlatis } from "@/lib/store";
import { cn } from "@/lib/utils";
import { BackupControls } from "@/components/mesa/backup-controls";
import { formatPlatisDay } from "@/data/calendar";

const TABS: { id: MesaTab; label: string; icon: typeof Map; master?: boolean }[] = [
  { id: "personagem", label: "Personagem", icon: UserRound },
  { id: "mapa", label: "Mapa", icon: Map },
  { id: "combate", label: "Combate", icon: Swords },
  { id: "config-combate", label: "Config. Combate", icon: Settings2, master: true },
  { id: "habilidades", label: "Habilidades", icon: ScrollText },
  { id: "inventario", label: "Inventário", icon: Backpack },
  { id: "mundo", label: "Mundo", icon: Dices },
  { id: "mesa", label: "Mesa", icon: Users, master: true },
];

// No celular a barra inferior tem 1 fileira: 4 abas principais + "Mais".
// O resto (Config. Combate, Habilidades, Mundo, Mesa) abre numa folha
// que sobe — nenhuma aba some, só sai do caminho.
const MOBILE_PRIMARY: MesaTab[] = ["personagem", "mapa", "combate", "inventario"];

export function MesaShell({
  children,
  sidebar,
}: {
  children: ReactNode;
  sidebar?: ReactNode;
}) {
  const role = usePlatis((s) => s.role);
  const platisDate = usePlatis((s) => s.platisDate);
  const tab = usePlatis((s) => s.tab);
  const setTab = usePlatis((s) => s.setTab);
  const [moreOpen, setMoreOpen] = useState(false);
  const tabs = TABS.filter((t) => !t.master || role === "mestre");
  const primaryTabs = tabs.filter((t) => MOBILE_PRIMARY.includes(t.id));
  const moreTabs = tabs.filter((t) => !MOBILE_PRIMARY.includes(t.id));
  const moreActive = moreTabs.some((t) => t.id === tab);

  function go(id: MesaTab) {
    setTab(id);
    setMoreOpen(false);
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bg px-4 py-2 lg:bg-bg/90 lg:py-3 lg:backdrop-blur-sm">
        <div className="flex min-w-0 flex-1 items-baseline gap-2 lg:block">
          <p className="font-display text-xl leading-none">Platis</p>
          <p className="text-[11px] tracking-wide text-muted uppercase">
            {role === "mestre" ? "Mestre da mesa" : "Jogador"}
          </p>
          {/* Backup no cabeçalho só no desktop; no celular ele mora
              na folha "Mais" da barra inferior. */}
          <BackupControls variant="discreet" className="mt-1 hidden lg:block" />
        </div>
        <p className="shrink-0 text-right leading-tight">
          <span className="block text-xs font-medium">
            {formatPlatisDay(platisDate)}
          </span>
          <span className="block text-[11px] text-muted">
            Ano {platisDate.year}
          </span>
        </p>
        <nav className="hidden items-center gap-1 lg:flex">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => go(t.id)}
              className={cn(
                "flex h-11 items-center gap-2 rounded-md px-3 text-sm",
                tab === t.id ? "bg-raised" : "text-muted hover:text-ink",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="mx-auto grid max-w-[1400px] gap-4 px-4 py-4 pb-24 lg:grid-cols-[minmax(0,1fr)_320px] lg:pb-6">
        <main className="min-w-0">{children}</main>
        {sidebar && <aside className="hidden lg:block">{sidebar}</aside>}
      </div>

      {/* Folha "Mais" do celular: abas restantes + backup. */}
      {moreOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-black/60"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-bg p-4 pb-6">
            <div className="grid grid-cols-2 gap-2">
              {moreTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => go(t.id)}
                  className={cn(
                    "flex min-h-12 items-center gap-2.5 rounded-md px-3 text-sm",
                    tab === t.id ? "bg-raised text-ink" : "bg-raised/50 text-muted",
                  )}
                >
                  <t.icon className="size-5 shrink-0" />
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <BackupControls variant="discreet" />
            </div>
          </div>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-1 border-t border-line bg-bg px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {primaryTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => go(t.id)}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-[11px]",
              tab === t.id ? "bg-raised text-ink" : "text-muted",
            )}
          >
            <t.icon className="size-5" />
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-[11px]",
            moreActive ? "bg-raised text-ink" : "text-muted",
          )}
        >
          <Ellipsis className="size-5" />
          Mais
        </button>
      </nav>
    </div>
  );
}
