import { Check, KeyRound, Lightbulb, LightbulbOff, Minus, Moon, Plus, Thermometer } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { DemoNote, Facts, Picture, field, h3, lead, outline, small, solid, wrap } from "../components/ui";
import { ROOM_TYPES, money, roomById, type Room } from "../data/hotel";
import { BOOKABLE, CHECK_IN, CHECK_OUT, HELP, ROOM_SERVICE } from "../data/services";
import { go } from "../router";
import { addDays, dayOf, longDate, plural, shortDate, timeOf } from "../system/dates";
import { ask, billOf, setControls, setStatus, useHotel, type Booking } from "../system/store";
import { KeyCard } from "./Home";

export default function MyStay({ wanted, onEnter }: { wanted: string | null; onEnter: (room: Room) => void }) {
  const hotel = useHotel();
  const live = hotel.bookings.filter((b) => b.status !== "cancelled");
  const booking = hotel.bookings.find((b) => b.ref === wanted) ?? live.find((b) => b.status === "in") ?? live.find((b) => b.status === "booked") ?? live[0];

  if (!booking) return <Empty />;
  return (
    <div className={`${wrap} pt-32 pb-24 lg:pt-40 lg:pb-32`}>
      {live.length > 1 && (
        <nav aria-label="Your bookings" className="mb-10 flex flex-wrap gap-3">
          {live.map((b) => (
            <button
              key={b.ref}
              onClick={() => go(`/my-stay?ref=${b.ref}`, true)}
              aria-current={b.ref === booking.ref}
              className={`rounded-pane border px-4 py-2.5 transition-colors ${b.ref === booking.ref ? "border-gold text-gold-light" : "border-line text-ash hover:text-ivory"}`}
            >
              {roomById(b.roomId)?.called}, {shortDate(b.arrive)}
            </button>
          ))}
        </nav>
      )}
      <Stay key={booking.ref} b={booking} onEnter={onEnter} />
    </div>
  );
}

function Empty() {
  const id = useId();
  const hotel = useHotel();
  const [ref, setRef] = useState("");
  const [missing, setMissing] = useState(false);
  return (
    <div className={`${wrap} grid gap-14 pt-32 pb-24 lg:grid-cols-[1.1fr_1fr] lg:gap-24 lg:pt-44 lg:pb-32`}>
      <div>
        <h1 className="font-display text-[44px] leading-[1.05] lg:text-[84px]">My stay</h1>
        <p className={`${lead} mt-5 max-w-[46ch]`}>
          Your key, your room's lights, supper and the bill all live here. It opens as soon as you have a booking.
        </p>
        <a href="#/stay" className={`${solid} mt-9`}>
          Book a room
        </a>
        <form
          noValidate
          className="mt-14 max-w-[440px] border-t border-line pt-8"
          onSubmit={(e) => {
            e.preventDefault();
            const found = hotel.bookings.find((b) => b.ref === ref.trim().toUpperCase());
            if (found) go(`/my-stay?ref=${found.ref}`);
            setMissing(!found);
          }}
        >
          <label htmlFor={id}>Already booked? Enter your reference</label>
          <div className="mt-2 flex gap-3">
            <input id={id} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="AU-" className={field} />
            <button className={small}>Find it</button>
          </div>
          {missing && <p className="mt-2 text-clay">No booking with that reference was made in this browser.</p>}
        </form>
      </div>
      <Picture photo={ROOM_TYPES.suite.photos[2]} className="h-[320px] lg:h-[640px]" />
    </div>
  );
}

const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line pt-8">
    <h2 className={h3}>{title}</h2>
    <div className="mt-6">{children}</div>
  </section>
);

function Stay({ b, onEnter }: { b: Booking; onEnter: (room: Room) => void }) {
  const hotel = useHotel();
  const room = roomById(b.roomId)!;
  const away = dayOf(b.arrive) - dayOf(hotel.today);
  const inHouse = b.status === "in";
  const [sure, setSure] = useState(false);
  const slots = hotel.slots.filter((s) => s.ref === b.ref);
  const jobs = hotel.jobs.filter((j) => !j.sample && j.roomId === b.roomId);
  const bill = billOf(b);

  const headline =
    b.status === "cancelled"
      ? "This stay is cancelled"
      : b.status === "out"
        ? "Thank you for staying"
        : inHouse
          ? `Good to have you here, ${b.first}`
          : away > 1
            ? `${plural(away, "day")} to go, ${b.first}`
            : away === 1
              ? `See you tomorrow, ${b.first}`
              : `Welcome, ${b.first}`;

  return (
    <>
      <h1 className="max-w-[18ch] font-display text-[44px] leading-[1.05] text-balance lg:text-[72px]">{headline}</h1>
      <p className="mt-4 text-[17px] text-ash">
        {longDate(b.arrive)} to {longDate(b.leave)}. Reference <span className="text-ivory">{b.ref}</span>
      </p>

      <div className="mt-14 grid gap-14 lg:grid-cols-[380px_1fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <Door b={b} away={away} />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button onClick={() => onEnter(room)} className={small}>
              Look around
            </button>
            <button onClick={() => go(`/tower?room=${room.id}`)} className={small}>
              Find my window
            </button>
          </div>
        </div>

        <div className="space-y-14">
          {inHouse && (
            <>
              <Panel title="Set the room">
                <RoomControls b={b} />
              </Panel>
              <Panel title="Order to the room">
                <Supper b={b} />
              </Panel>
              <Panel title="Ask the front desk">
                <div className="flex flex-wrap gap-2.5">
                  {HELP.map((h) => (
                    <button key={h.id} onClick={() => ask(b, h.name)} className={small}>
                      {h.name}
                    </button>
                  ))}
                </div>
              </Panel>
            </>
          )}

          {jobs.length > 0 && (
            <Panel title="On its way">
              <ul className="border-t border-line">
                {jobs.map((j) => (
                  <li key={j.id} className="flex items-baseline justify-between gap-6 border-b border-line py-3.5">
                    <span>
                      {j.label}
                      {j.detail && <span className="block text-[15px] text-ash">{j.detail}</span>}
                    </span>
                    <span className={`shrink-0 text-[15px] ${j.progress === "done" ? "text-leaf" : j.progress === "doing" ? "text-gold-light" : "text-ash"}`}>
                      {j.progress === "done" ? "Done" : j.progress === "doing" ? "Someone is on it" : `Asked at ${timeOf(j.at)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Tables and treatments">
            {slots.length > 0 && (
              <ul className="mb-6 border-t border-line">
                {slots.map((s) => (
                  <li key={s.id} className="flex justify-between gap-6 border-b border-line py-3.5">
                    <span>{BOOKABLE[s.place].title}</span>
                    <span className="text-right text-ash">
                      {shortDate(s.date)}, {s.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-3">
              <a href="#/dining?book=1" className={small}>
                Book a table
              </a>
              <a href="#/spa?book=1" className={small}>
                Book a treatment
              </a>
            </div>
          </Panel>

          <Panel title="The bill">
            <Facts
              items={[
                [`${room.called}, ${plural(bill.nights, "night")}`, money(bill.room)],
                ...bill.extras.map((e) => [e.name, money(e.cost)] as [string, string]),
                ["City tax", money(bill.tax)],
                ...b.charges.map((c) => [`${c.label}, ${timeOf(c.at)}`, money(c.amount)] as [string, string]),
              ]}
            />
            <p className="mt-5 flex items-baseline justify-between">
              <span>{b.status === "out" ? "Settled" : "So far"}</span>
              <span className="text-[36px] leading-none font-medium tabular-nums">{money(bill.total)}</span>
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {inHouse &&
                (sure ? (
                  <>
                    <button onClick={() => setStatus(b.ref, "out")} className={solid}>
                      Yes, check out
                    </button>
                    <button onClick={() => setSure(false)} className={outline}>
                      Stay a little longer
                    </button>
                  </>
                ) : (
                  <button onClick={() => setSure(true)} className={outline}>
                    Check out
                  </button>
                ))}
              {b.status === "booked" &&
                away > 0 &&
                (sure ? (
                  <>
                    <button onClick={() => setStatus(b.ref, "cancelled")} className={solid}>
                      Yes, cancel it
                    </button>
                    <button onClick={() => setSure(false)} className={outline}>
                      Keep the booking
                    </button>
                  </>
                ) : (
                  <button onClick={() => setSure(true)} className={outline}>
                    Cancel this booking
                  </button>
                ))}
              {(b.status === "out" || b.status === "cancelled") && (
                <a href="#/stay" className={solid}>
                  Book another room
                </a>
              )}
            </div>
            <div className="mt-6">
              <DemoNote />
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

/** Check-in, then the key. */
function Door({ b, away }: { b: Booking; away: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => setOpen(false), 5000);
    return () => window.clearTimeout(t);
  }, [open]);
  const room = roomById(b.roomId)!;

  return (
    <div>
      <KeyCard roomId={b.roomId} />
      <div className="mt-6" aria-live="polite">
        {b.status === "in" ? (
          <button
            onClick={() => setOpen(true)}
            className={`${button(open)} w-full`}
          >
            {open ? <Check size={20} /> : <KeyRound size={20} />}
            {open ? `${room.called} is open` : "Open the door"}
          </button>
        ) : b.status === "booked" ? (
          away <= 1 ? (
            <>
              <button onClick={() => setStatus(b.ref, "in")} className={`${solid} w-full`}>
                Check in now
              </button>
              <p className="mt-3 text-[15px] leading-relaxed text-ash">Your key works as soon as you have checked in. Rooms are ready from {CHECK_IN}.</p>
            </>
          ) : (
            <p className="leading-relaxed text-ash">
              You can check in from {longDate(addDays(b.arrive, -1))}. The room is ready at {CHECK_IN} on the day, and yours until {CHECK_OUT} when you leave.
            </p>
          )
        ) : (
          <p className="text-ash">This key no longer opens the door.</p>
        )}
      </div>
    </div>
  );
}
const button = (open: boolean) =>
  `inline-flex items-center justify-center gap-2.5 rounded-pane px-6 py-3.5 font-medium transition-colors ${open ? "bg-leaf text-night" : "bg-gold text-night hover:bg-gold-light"}`;

function RoomControls({ b }: { b: Booking }) {
  const c = b.controls ?? { lights: true, warmth: 21, curtains: true, quiet: false };
  const tile = (on: boolean) =>
    `flex min-h-[132px] flex-col justify-between rounded-pane border p-5 text-left transition-colors ${on ? "border-gold bg-gold/12" : "border-line hover:border-ash/60"}`;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <button aria-pressed={c.lights} onClick={() => setControls(b.ref, { lights: !c.lights })} className={tile(c.lights)}>
          {c.lights ? <Lightbulb className="text-gold-light" /> : <LightbulbOff className="text-ash" />}
          <span>
            <span className="block font-display text-xl">Lights</span>
            <span className="text-ash">{c.lights ? "On" : "Off"}</span>
          </span>
        </button>
        <div className={tile(false)}>
          <Thermometer className="text-gold-light" />
          <div className="flex items-end justify-between">
            <span>
              <span className="block font-display text-xl">Warmth</span>
              <span className="text-ash tabular-nums">{c.warmth}°C</span>
            </span>
            <span className="flex gap-1">
              <button aria-label="Cooler" disabled={c.warmth <= 16} onClick={() => setControls(b.ref, { warmth: c.warmth - 1 })} className="grid size-10 place-items-center rounded-pane border border-line enabled:hover:border-gold disabled:opacity-40">
                <Minus size={17} />
              </button>
              <button aria-label="Warmer" disabled={c.warmth >= 26} onClick={() => setControls(b.ref, { warmth: c.warmth + 1 })} className="grid size-10 place-items-center rounded-pane border border-line enabled:hover:border-gold disabled:opacity-40">
                <Plus size={17} />
              </button>
            </span>
          </div>
        </div>
        <button aria-pressed={c.curtains} onClick={() => setControls(b.ref, { curtains: !c.curtains })} className={tile(c.curtains)}>
          <span aria-hidden className="flex h-6 w-9 justify-between border-t-2 border-gold-light">
            <span className={`bg-gold-light/70 transition-all duration-500 ${c.curtains ? "w-1.5" : "w-[17px]"}`} />
            <span className={`bg-gold-light/70 transition-all duration-500 ${c.curtains ? "w-1.5" : "w-[17px]"}`} />
          </span>
          <span>
            <span className="block font-display text-xl">Curtains</span>
            <span className="text-ash">{c.curtains ? "Open" : "Closed"}</span>
          </span>
        </button>
        <button aria-pressed={c.quiet} onClick={() => setControls(b.ref, { quiet: !c.quiet })} className={tile(c.quiet)}>
          <Moon className={c.quiet ? "text-gold-light" : "text-ash"} />
          <span>
            <span className="block font-display text-xl">Do not disturb</span>
            <span className="text-ash">{c.quiet ? "On, and the front desk knows" : "Off"}</span>
          </span>
        </button>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-ash">
        Your window on the tower follows the lights. Turn them off, then choose “Find my window” to see.
      </p>
    </>
  );
}

function Supper({ b }: { b: Booking }) {
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [sent, setSent] = useState(false);
  const chosen = ROOM_SERVICE.filter((m) => basket[m.id]);
  const total = chosen.reduce((a, m) => a + m.price * basket[m.id], 0);
  const add = (id: string, n: number) => {
    setSent(false);
    setBasket((x) => ({ ...x, [id]: Math.max(0, (x[id] ?? 0) + n) }));
  };
  const step = "grid size-10 place-items-center rounded-pane border border-line transition-colors enabled:hover:border-gold disabled:opacity-30";
  return (
    <>
      <ul className="grid border-t border-line md:grid-cols-2 md:gap-x-10">
        {ROOM_SERVICE.map((m) => (
          <li key={m.id} className="flex items-center gap-4 border-b border-line py-3">
            <span className="min-w-0 flex-1">
              <span className="block">{m.name}</span>
              <span className="block text-[15px] text-ash">
                {m.note}, {money(m.price)}
              </span>
            </span>
            <button aria-label={`One less ${m.name}`} disabled={!basket[m.id]} onClick={() => add(m.id, -1)} className={step}>
              <Minus size={16} />
            </button>
            <span className="w-4 text-center tabular-nums">{basket[m.id] ?? 0}</span>
            <button aria-label={`One more ${m.name}`} onClick={() => add(m.id, 1)} className={step}>
              <Plus size={16} />
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="mt-6 flex flex-wrap items-center gap-5">
        <button
          disabled={!total}
          onClick={() => {
            ask(b, "Order to the room", total, chosen.map((m) => `${basket[m.id]} × ${m.name}`).join(", "));
            setBasket({});
            setSent(true);
          }}
          className={solid}
        >
          {total ? `Order for ${money(total)}` : "Order"}
        </button>
        {sent && <span className="text-leaf">The kitchen has it. It is on your bill.</span>}
      </div>
    </>
  );
}

