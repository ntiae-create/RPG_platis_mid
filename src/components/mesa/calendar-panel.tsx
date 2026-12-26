import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { usePlatis } from "@/lib/store";
import {
  DAYS_PER_MONTH,
  DIA_DO_COLAPSO,
  HOLIDAYS_AFTER_PAIR,
  MONTH_PAIRS,
  dayOfYearForHoliday,
  dayOfYearForMonthDay,
  formatPlatisDate,
  platisDayInfo,
  type PlatisHoliday,
  type PlatisMonth,
} from "@/data/calendar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Calendário de Platis (26/12/2026): ano de 333 dias, 4 pares de
 * meses de 41 dias com um feriado entre cada par e o Dia do Colapso
 * fechando o ano. Mora na seção que era o "Mapa do Mestre" (era só
 * um módulo vazio). Só o mestre avança/muda a data da campanha; a
 * data atual aparece no canto superior para todo mundo (shell.tsx).
 */
export function CalendarPanel() {
  const platisDate = usePlatis((s) => s.platisDate);
  const role = usePlatis((s) => s.role);
  const advancePlatisDay = usePlatis((s) => s.advancePlatisDay);
  const setPlatisDate = usePlatis((s) => s.setPlatisDate);
  const isMaster = role === "mestre";

  const today = platisDayInfo(platisDate.dayOfYear);
  const [openMonthId, setOpenMonthId] = useState<string>(
    today.kind === "month" ? today.month.id : MONTH_PAIRS[0][0].id,
  );
  const openMonth: PlatisMonth =
    MONTH_PAIRS.flat().find((m) => m.id === openMonthId) ?? MONTH_PAIRS[0][0];

  function setToDayOfYear(dayOfYear: number | null) {
    if (!isMaster || dayOfYear === null) return;
    setPlatisDate({ year: platisDate.year, dayOfYear });
  }

  function monthRow(month: PlatisMonth) {
    const isToday = today.kind === "month" && today.month.id === month.id;
    const isOpen = openMonth.id === month.id;
    return (
      <button
        key={month.id}
        type="button"
        onClick={() => setOpenMonthId(month.id)}
        className={cn(
          "flex w-full items-center gap-3 rounded-md border border-line px-3 py-2.5 text-left",
          isOpen ? "bg-raised" : "bg-bg",
        )}
      >
        <span
          className="size-3 shrink-0 rounded-full"
          style={{ backgroundColor: month.color }}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{month.name}</span>
          <span className="block text-xs text-muted">
            {month.affinityLabel} · {DAYS_PER_MONTH} dias
          </span>
        </span>
        {isToday && (
          <span className="shrink-0 text-xs font-medium text-amber-300">
            hoje · dia {today.kind === "month" ? today.day : ""}
          </span>
        )}
      </button>
    );
  }

  function holidayRow(holiday: PlatisHoliday, last = false) {
    const isToday =
      today.kind === "holiday" && today.holiday.id === holiday.id;
    return (
      <button
        key={holiday.id}
        type="button"
        disabled={!isMaster}
        onClick={() => setToDayOfYear(dayOfYearForHoliday(holiday.id))}
        className={cn(
          "flex w-full items-center gap-3 rounded-md border border-dashed px-3 py-2 text-left",
          isToday
            ? "border-amber-300/70 bg-raised"
            : "border-amber-300/40 bg-bg",
          !isMaster && "cursor-default",
        )}
      >
        <CalendarDays className="size-4 shrink-0 text-amber-300" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-amber-200">
            {holiday.name}
          </span>
          <span className="block truncate text-xs text-muted">
            {last ? holiday.note : `Feriado · ${holiday.note}`}
          </span>
        </span>
        {isToday && (
          <span className="shrink-0 text-xs font-medium text-amber-300">
            hoje
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] tracking-wide text-muted uppercase">
            Data do mundo
          </p>
          <p className="font-display text-2xl leading-tight">
            {formatPlatisDate(platisDate)}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Ano de 333 dias · 4 pares de meses · 5 dias fora do calendário
          </p>
        </div>
        {isMaster && (
          <Button onClick={advancePlatisDay}>Avançar um dia</Button>
        )}
      </div>

      <div className="space-y-2">
        {MONTH_PAIRS.map((pair, pairIndex) => (
          <div key={pair[0].id} className="space-y-2">
            <div className="space-y-1.5 rounded-lg border border-line/60 p-2">
              {pair.map((month) => monthRow(month))}
            </div>
            {holidayRow(HOLIDAYS_AFTER_PAIR[pairIndex])}
          </div>
        ))}
        {holidayRow(DIA_DO_COLAPSO, true)}
      </div>

      <div className="panel space-y-3 p-4">
        <div>
          <h3 className="font-display text-2xl">
            {openMonth.name}
            <span className="ml-2 align-middle text-sm text-muted">
              {openMonth.affinityLabel}
            </span>
          </h3>
          <p className="mt-1 text-sm text-muted">{openMonth.note}</p>
          {isMaster && (
            <p className="mt-1 text-xs text-muted">
              Toque num dia para marcar a data da campanha nele.
            </p>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: DAYS_PER_MONTH }, (_, i) => i + 1).map(
            (day) => {
              const isToday =
                today.kind === "month" &&
                today.month.id === openMonth.id &&
                today.day === day;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!isMaster}
                  onClick={() =>
                    setToDayOfYear(dayOfYearForMonthDay(openMonth.id, day))
                  }
                  className={cn(
                    "grid aspect-square place-items-center rounded-md border text-sm",
                    isToday
                      ? "border-amber-300 bg-raised font-semibold text-amber-200"
                      : "border-line bg-bg text-muted",
                    !isMaster && "cursor-default",
                  )}
                >
                  {day}
                </button>
              );
            },
          )}
        </div>
      </div>
    </div>
  );
}
