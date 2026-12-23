import { ArrowRight, Box } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import Calendar from "../components/Calendar";
import Elevation from "../components/Elevation";
import { Counter, DemoNote, Facts, field, h3, outline, small, solid, wrap } from "../components/ui";
import { FLOORS, ROOM_TYPES, STAY_TYPES, isStay, money, roomById, whereIs, type Room } from "../data/hotel";
import { EXTRAS } from "../data/services";
import { go } from "../router";
import { longDate, nightsBetween, plural, shortDate } from "../system/dates";
import { billOf, book, freeRooms, isFree, nightlyRates, setTrip, useHotel } from "../system/store";

const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

export default function Stay({ wanted, onEnter }: { wanted: string | null; onEnter: (room: Room) => void }) {
  const id = useId();
  const { trip } = useHotel();
  const [guest, setGuest] = useState({ first: "", last: "", email: "", note: "" });
  const [tried, setTried] = useState(false);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (isStay(wanted)) setTrip({ type: wanted });
  }, [wanted]);

  const room = roomById(trip.roomId);
  const type = ROOM_TYPES[trip.type];
  const nights = nightsBetween(trip.arrive, trip.leave);
  const free = freeRooms(trip.type, trip.arrive, trip.leave);
  const cost = useMemo(() => new Map(free.map((r) => [r.id, sum(nightlyRates(r, trip.arrive, trip.leave))])), [free, trip.arrive, trip.leave]);
  const cheapest = [...free].sort((a, b) => cost.get(a.id)! - cost.get(b.id)!)[0];
  const priced = room ?? cheapest;
  const bill = priced
    ? billOf({ nightly: nightlyRates(priced, trip.arrive, trip.leave), extras: trip.extras, guests: trip.guests, charges: [] })
    : null;
  const levels = useMemo(() => FLOORS.filter((f) => f.type === trip.type).reverse(), [trip.type]);

  const wrong = {
    room: !room,
    first: guest.first.trim().length < 1,
    last: guest.last.trim().length < 1,
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(guest.email.trim()),
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setLost(false);
    if (wrong.room) return document.getElementById("choose-room")?.scrollIntoView({ behavior: "smooth" });
    if (wrong.first || wrong.last || wrong.email) return;
    const ref = book({ first: guest.first.trim(), last: guest.last.trim(), email: guest.email.trim(), note: guest.note.trim() });
    if (ref) go(`/my-stay?ref=${ref}`);
    else setLost(true);
  };

  const text = (key: keyof typeof guest, label: string, error: string, auto: string, kind = "text") => (
    <div>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        type={kind}
        autoComplete={auto}
        value={guest[key]}
        aria-invalid={tried && wrong[key as keyof typeof wrong]}
        onChange={(e) => setGuest({ ...guest, [key]: e.target.value })}
        className={`${field} mt-2`}
      />
      {tried && wrong[key as keyof typeof wrong] && <p className="mt-2 text-clay">{error}</p>}
    </div>
  );

  return (
    <div className={`${wrap} pt-32 pb-24 lg:pt-40 lg:pb-32`}>
      <h1 className="font-display text-[44px] leading-[1.05] lg:text-[72px]">Book your room</h1>
      <form onSubmit={submit} noValidate className="mt-12 grid gap-14 lg:grid-cols-[1fr_400px] lg:gap-16">
        <div className="min-w-0 space-y-16">
          <section>
            <h2 className={h3}>Which room, and how many of you?</h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {STAY_TYPES.map((t) => {
                const on = t === trip.type;
                const n = freeRooms(t, trip.arrive, trip.leave).length;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTrip({ type: t })}
                    className={`overflow-hidden rounded-pane border text-left transition-colors ${on ? "border-gold" : "border-line hover:border-ash/60"}`}
                  >
                    <img src={ROOM_TYPES[t].photos[0].src} alt="" className={`h-32 w-full object-cover transition-opacity ${on ? "" : "opacity-60"}`} />
                    <span className="block p-4">
                      <span className={`block font-display text-xl ${on ? "text-gold-light" : ""}`}>{ROOM_TYPES[t].name}</span>
                      <span className="mt-1 block text-[15px] text-ash">
                        Up to {plural(ROOM_TYPES[t].guests!, "guest")}, {n ? `${n} free` : "full"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-5 max-w-[220px]">
              <span>Guests</span>
              <div className="mt-2">
                <Counter what="Guests" value={trip.guests} min={1} max={6} onChange={(n) => setTrip({ guests: n })} />
              </div>
            </div>
          </section>

          <section>
            <h2 className={`${h3} mb-7`}>When?</h2>
            <Calendar type={trip.type} arrive={trip.arrive} leave={trip.leave} onChange={(arrive, leave) => setTrip({ arrive, leave })} />
          </section>

          <section id="choose-room" className="scroll-mt-28">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className={h3}>Choose your room</h2>
              <button type="button" onClick={() => go("/tower?free=1")} className={small}>
                <Box size={17} />
                Choose on the tower
              </button>
            </div>
            {free.length ? (
              <>
                <p className="mt-3 text-ash">
                  Lit rooms are free from {shortDate(trip.arrive)} to {shortDate(trip.leave)}. Higher and river side cost a little more.
                </p>
                <div className="mt-6">
                  <Elevation
                    numbers
                    floors={levels}
                    onPick={(r) => setTrip({ roomId: r.id })}
                    cell={(r) => {
                      if (r.id === trip.roomId) return { className: "bg-gold text-night font-semibold", label: `${r.called}, chosen` };
                      return isFree(r.id, trip.arrive, trip.leave)
                        ? { className: "bg-gold/22 text-gold-light hover:bg-gold/50 hover:text-ivory", label: `${r.called}, ${money(cost.get(r.id) ?? 0)} for ${plural(nights, "night")}` }
                        : { className: "bg-coal text-ash/35", label: `${r.called}, taken`, disabled: true };
                    }}
                  />
                </div>
                <button type="button" onClick={() => setTrip({ roomId: cheapest.id })} className={`${small} mt-5`}>
                  Pick the lowest price for me
                </button>
              </>
            ) : (
              <p className="mt-4 max-w-[52ch] leading-relaxed text-ash">
                Every {type.name} is taken on at least one of these nights. Try other dates in the calendar, or another kind of room.
              </p>
            )}
            {tried && wrong.room && <p className="mt-3 text-clay">Choose a room to continue.</p>}
          </section>

          <section>
            <h2 className={h3}>Anything to add?</h2>
            <div className="mt-6 border-t border-line">
              {EXTRAS.map((x) => {
                const line = billOf({ nightly: Array(nights).fill(0), extras: [x.id], guests: trip.guests, charges: [] }).extras[0];
                return (
                  <label key={x.id} className="flex cursor-pointer items-center gap-4 border-b border-line py-4">
                    <input
                      type="checkbox"
                      checked={trip.extras.includes(x.id)}
                      onChange={(e) => setTrip({ extras: e.target.checked ? [...trip.extras, x.id] : trip.extras.filter((i) => i !== x.id) })}
                      className="size-5 accent-[#cba65e]"
                    />
                    <span className="flex-1">
                      <span className="block">{x.name}</span>
                      <span className="block text-[15px] text-ash">{x.note}</span>
                    </span>
                    <span className="tabular-nums">{money(line.cost)}</span>
                  </label>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className={h3}>Who is staying?</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {text("first", "First name", "Enter a first name.", "given-name")}
              {text("last", "Last name", "Enter a last name.", "family-name")}
              <div className="sm:col-span-2">{text("email", "Email", "Enter an email address, like name@example.com.", "email", "email")}</div>
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-note`}>Anything we should know</label>
                <textarea id={`${id}-note`} rows={3} value={guest.note} onChange={(e) => setGuest({ ...guest, note: e.target.value })} className={`${field} mt-2 h-auto py-3`} />
              </div>
            </div>
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-pane border border-gold/45 bg-coal">
            <img src={type.photos[0].src} alt="" className="h-44 w-full rounded-t-pane object-cover" />
            <div className="p-6">
              <p className="font-display text-[28px] leading-tight text-gold-light">{room ? room.called : type.name}</p>
              <p className="mt-1 text-ash">{room ? whereIs(room) : "No room chosen yet"}</p>
              <p className="mt-4 leading-relaxed">
                {longDate(trip.arrive)} to {longDate(trip.leave)}, {plural(trip.guests, "guest")}
              </p>
              {bill ? (
                <>
                  <Facts
                    className="mt-5"
                    items={[
                      [plural(nights, "night"), money(bill.room)],
                      ...bill.extras.map((e) => [e.name, money(e.cost)] as [string, string]),
                      ["City tax", money(bill.tax)],
                    ]}
                  />
                  <p className="mt-5 flex items-baseline justify-between gap-4">
                    <span>{room ? "Total" : "Total from"}</span>
                    <span className="text-[34px] leading-none font-medium tabular-nums">{money(bill.total)}</span>
                  </p>
                </>
              ) : (
                <p className="mt-5 text-ash">Nothing is free on these dates.</p>
              )}
              <button type="submit" disabled={!free.length} className={`${solid} mt-6 w-full`}>
                Book this room
                <ArrowRight size={18} />
              </button>
              {room && (
                <button type="button" onClick={() => onEnter(room)} className={`${outline} mt-3 w-full`}>
                  Look around it first
                </button>
              )}
              {tried && !wrong.room && (wrong.first || wrong.last || wrong.email) && <p className="mt-3 text-clay">Add your name and email to finish.</p>}
              {lost && <p className="mt-3 text-clay">Somebody has just taken that room. Please choose another.</p>}
            </div>
          </div>
          <div className="mt-4 px-1">
            <DemoNote />
          </div>
        </aside>
      </form>
    </div>
  );
}

