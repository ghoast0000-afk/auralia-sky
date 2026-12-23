import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { money, type StayType } from "../data/hotel";
import { addDays, dayOf, longDate, monthName, todayIso } from "../system/dates";
import { lowestRate, useHotel } from "../system/store";

const firstOf = (iso: string) => `${iso.slice(0, 7)}-01`;
const nextMonth = (iso: string, n: number) => {
  const d = new Date(firstOf(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Two months with the lowest price for each night. Click to arrive, click again to leave. */
export default function Calendar({
  type,
  arrive,
  leave,
  onChange,
}: {
  type: StayType;
  arrive: string;
  leave: string;
  onChange: (arrive: string, leave: string) => void;
}) {
  const hotel = useHotel();
  const today = todayIso();
  const [month, setMonth] = useState(() => firstOf(arrive));
  const [from, setFrom] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const prices = useMemo(() => {
    const map = new Map<string, number | null>();
    for (let d = month; d < nextMonth(month, 2); d = addDays(d, 1)) if (d >= today) map.set(d, lowestRate(type, d));
    return map;
  }, [month, type, today, hotel]);

  const a = from ?? arrive;
  const b = from ? (over && over > from ? over : from) : leave;

  const pick = (d: string) => {
    if (from && d > from) {
      onChange(from, d);
      setFrom(null);
    } else setFrom(d);
  };

  const grid = (first: string) => {
    const lead = (new Date(first).getUTCDay() + 6) % 7;
    const count = dayOf(nextMonth(first, 1)) - dayOf(first);
    return (
      <div key={first}>
        <p className="text-center font-display text-xl">{monthName(first)}</p>
        <div className="mt-4 grid grid-cols-7 gap-y-1 text-center">
          {WEEK.map((w) => (
            <span key={w} className="pb-2 text-[14px] text-ash">
              {w}
            </span>
          ))}
          {Array.from({ length: count }, (_, i) => {
            const d = addDays(first, i);
            const past = d < today;
            const price = prices.get(d);
            const end = d === a || d === b;
            const inside = d > a && d < b;
            // the day you leave can be a full night
            const full = !past && price === null && !(from && d > from);
            return (
              <button
                key={d}
                type="button"
                style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                disabled={past || full}
                onClick={() => pick(d)}
                onPointerEnter={() => setOver(d)}
                aria-pressed={end}
                aria-label={`${longDate(d)}, ${past ? "past" : price ? `from ${money(price)}` : "full"}`}
                className={`flex h-14 flex-col items-center justify-center transition-colors ${
                  end ? "rounded-pane bg-gold text-night" : inside ? "bg-gold/18" : "enabled:hover:bg-stone"
                } ${past ? "text-ash/30" : full ? "text-ash/50" : ""}`}
              >
                <span className="text-[16px] leading-tight tabular-nums">{i + 1}</span>
                {!past && (
                  <span className={`text-[13px] leading-tight tabular-nums ${end ? "" : "text-ash"}`}>
                    {price ? (price >= 1000 ? `$${(price / 1000).toFixed(1)}k` : `$${price}`) : "Full"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const arrow = "absolute top-0 grid size-9 place-items-center rounded-pane text-ash transition-colors enabled:hover:text-gold-light disabled:opacity-25";
  return (
    <div className="relative" onPointerLeave={() => setOver(null)}>
      <button type="button" aria-label="Earlier month" disabled={month <= firstOf(today)} onClick={() => setMonth(nextMonth(month, -1))} className={`${arrow} left-0`}>
        <ChevronLeft size={20} />
      </button>
      <button type="button" aria-label="Later month" disabled={month >= nextMonth(today, 5)} onClick={() => setMonth(nextMonth(month, 1))} className={`${arrow} right-0`}>
        <ChevronRight size={20} />
      </button>
      <div className="grid gap-10 md:grid-cols-2">
        {grid(month)}
        <div className="hidden md:block">{grid(nextMonth(month, 1))}</div>
      </div>
      <p aria-live="polite" className="mt-5 text-ash">
        {from ? `Arriving ${longDate(from)}. Now choose the day you leave.` : "Prices are the lowest for that night. Choose the day you arrive, then the day you leave."}
      </p>
    </div>
  );
}
