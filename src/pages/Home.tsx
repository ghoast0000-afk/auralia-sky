import { ArrowRight, Plus } from "lucide-react";
import { useState } from "react";
import Elevation from "../components/Elevation";
import TripBar from "../components/TripBar";
import { LookAround, Picture, h2, lead, outline, solid, wrap } from "../components/ui";
import { FLOORS, ROOM_TYPES, STAY_TYPES, TYPE_ORDER, firstRoomOf, isStay, money, whereIs, type Room, type RoomTypeId, type StayType } from "../data/hotel";
import { EVENTS, QUESTIONS, type Bookable } from "../data/services";
import { go } from "../router";
import { plural, shortDate } from "../system/dates";
import { billOf, freeRooms, isFree, nightlyRates, openTimes, setTrip, useHotel } from "../system/store";

type Enter = (room: Room) => void;

export default function Home({ failed, onEnter }: { failed: boolean; onEnter: Enter }) {
  return (
    <>
      <section className="relative flex h-svh min-h-[660px] flex-col">
        <div className="absolute inset-0 bg-linear-to-b from-night/75 via-night/20 via-60% to-transparent lg:bg-linear-to-r lg:from-night/80 lg:via-night/25 lg:via-45% lg:to-transparent lg:to-65%" />
        <div className={`${wrap} relative flex flex-1 flex-col pt-28 lg:justify-center lg:pt-10`}>
          <h1 className="max-w-[11ch] font-display text-[44px] leading-[1.04] text-balance lg:text-[clamp(60px,5.8vw,96px)]">
            See your room before you book it
          </h1>
          <p className="mt-6 max-w-[40ch] text-[17px] leading-relaxed text-ivory/90 lg:text-lg">
            Aurelia is a 25-level hotel on the river. Click any window on the tower and step inside.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#/tower" className={`${solid} pointer-events-auto`}>
              Explore the tower
              <ArrowRight size={18} />
            </a>
            <a href="#/rooms" className={`${outline} pointer-events-auto`}>
              See the rooms
            </a>
          </div>
          {failed && (
            <p className="mt-6 max-w-[42ch] text-ivory/90">
              The 3D tower needs WebGL, which this browser has turned off. The rooms and prices are all still here.
            </p>
          )}
        </div>
        <div className={`${wrap} relative pb-5 lg:pb-8`}>
          <TripBar />
        </div>
      </section>

      <div className="pointer-events-auto relative bg-night">
        <section className={`${wrap} pt-24 pb-24 lg:pt-36 lg:pb-32`}>
          <div className="grid gap-6 lg:grid-cols-[1fr_440px] lg:items-end">
            <h2 className={`${h2} max-w-[14ch]`}>Black marble, brass light and a long view</h2>
            <p className={lead}>
              There are three kinds of room at Aurelia. Every one has glass from floor to ceiling, and you can look around all of
              them from here.
            </p>
          </div>
          <div className="mt-14 grid gap-x-6 gap-y-14 lg:grid-cols-2">
            <RoomCard id="penthouse" wide />
            <RoomCard id="suite" />
            <RoomCard id="deluxe" />
          </div>
        </section>

        <Directory onEnter={onEnter} />
        <Tonight />
        <Evening onEnter={onEnter} />
        <Water onEnter={onEnter} />
        <Pocket />
        <Gatherings />
        <Questions />

        <section className="relative flex min-h-[560px] items-center lg:h-[78svh]">
          <Picture photo={ROOM_TYPES.skybar.photos[2]} className="absolute inset-0" />
          <div className="absolute inset-0 bg-linear-to-r from-night/90 via-night/55 to-night/10" />
          <div className={`${wrap} relative`}>
            <h2 className={`${h2} max-w-[13ch]`}>Stay for the last hour of light</h2>
            <p className="mt-5 max-w-[38ch] text-[17px] leading-relaxed text-ivory/90">
              Pick your dates, choose the window you want, and see what it comes to.
            </p>
            <a href="#/stay" className={`${solid} mt-9`}>
              Book a room
              <ArrowRight size={18} />
            </a>
          </div>
        </section>
      </div>
    </>
  );
}

export function RoomCard({ id, wide = false }: { id: StayType; wide?: boolean }) {
  const t = ROOM_TYPES[id];
  return (
    <a href={`#${t.href}`} className={`group block ${wide ? "lg:col-span-2" : ""}`}>
      <Picture photo={t.photos[0]} className={wide ? "h-[320px] lg:h-[640px]" : "h-[300px] lg:h-[430px]"} />
      <span className="mt-5 flex items-baseline justify-between gap-6">
        <span className="font-display text-[26px] transition-colors group-hover:text-gold-light">{t.name}</span>
        <span className="shrink-0 text-ash">
          from <span className="text-gold-light">{money(t.rate!)}</span> a night
        </span>
      </span>
      <span className="mt-1 block text-ash">
        {t.size}, sleeps {t.guests}, {t.levels.toLowerCase()}
      </span>
    </a>
  );
}

/** Every level by name, with a picture of what is on it. */
function Directory({ onEnter }: { onEnter: Enter }) {
  const [on, setOn] = useState(24);
  const levels = [...FLOORS].reverse();
  const photos: Record<number, number> = {};
  FLOORS.forEach((f) => (photos[f.index] = isStay(f.type) && f.type !== "penthouse" ? f.index % 3 : 0));
  const floor = FLOORS[on];
  const show = `${floor.type}-${photos[on]}`;
  return (
    <section className="border-y border-line bg-coal">
      <div className={`${wrap} grid gap-12 py-24 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-32`}>
        <div>
          <h2 className={h2}>From the roof down</h2>
          <p className={`${lead} mt-5 max-w-[44ch]`}>
            Every level has a name. They climb from the river, through dark stone and warm metal, to the night sky.
          </p>
          <ul className="mt-10 border-t border-line">
            {levels.map((f) => {
              const active = f.index === on;
              return (
                <li key={f.index} className="border-b border-line">
                  <button
                    onPointerEnter={() => setOn(f.index)}
                    onFocus={() => setOn(f.index)}
                    onClick={() => (f.rooms.length === 1 ? onEnter(f.rooms[0]) : go(`/tower?level=${f.index}`))}
                    className="flex w-full items-baseline gap-4 py-2.5 text-left"
                  >
                    <span className="w-7 text-ash tabular-nums">{f.label}</span>
                    <span className={`flex-1 font-display text-[22px] transition-colors ${active ? "text-gold-light" : ""}`}>{f.called}</span>
                    <span className="text-[15px] text-ash">{ROOM_TYPES[f.type].name}</span>
                    <ArrowRight size={18} className={`self-center text-gold transition-opacity ${active ? "opacity-100" : "opacity-0"}`} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="hidden lg:block">
          <div className="sticky top-28 h-[min(720px,calc(100svh-9rem))]">
            {TYPE_ORDER.flatMap((t) =>
              ROOM_TYPES[t].photos.map((p, i) => (
                <img
                  key={`${t}-${i}`}
                  src={p.src}
                  alt={show === `${t}-${i}` ? p.alt : ""}
                  loading="lazy"
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${show === `${t}-${i}` ? "opacity-100" : "opacity-0"}`}
                />
              )),
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Live: which windows are free for the visitor's dates. */
function Tonight() {
  const { trip } = useHotel();
  const [room, setRoom] = useState<Room | null>(null);
  const nights = nightlyRates(firstRoomOf("deluxe"), trip.arrive, trip.leave).length;
  const counts = STAY_TYPES.map((t) => [t, freeRooms(t, trip.arrive, trip.leave).length] as const);
  const free = room ? isFree(room.id, trip.arrive, trip.leave) : false;
  return (
    <section className={`${wrap} grid gap-12 py-24 lg:grid-cols-[1fr_1.15fr] lg:gap-20 lg:py-32`}>
      <div>
        <h2 className={`${h2} max-w-[12ch]`}>Pick the exact window</h2>
        <p className={`${lead} mt-5 max-w-[44ch]`}>
          Each square is a room. The lit ones are free from {shortDate(trip.arrive)} to {shortDate(trip.leave)}.
        </p>
        <ul className="mt-9 border-t border-line">
          {counts.map(([t, n]) => (
            <li key={t} className="flex justify-between gap-6 border-b border-line py-3.5">
              <span>{ROOM_TYPES[t].name}</span>
              <span className={n ? "text-gold-light" : "text-ash"}>{n ? `${n} free` : "Full"}</span>
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="mt-8 min-h-[92px]">
          {room ? (
            <>
              <p className="font-display text-[30px] leading-tight text-gold-light">{room.called}</p>
              <p className="mt-1 text-ash">
                {whereIs(room)}.{" "}
                {free ? `${money(billOf({ nightly: nightlyRates(room, trip.arrive, trip.leave), extras: [], guests: 0, charges: [] }).room)} for ${plural(nights, "night")}.` : "Taken on these dates."}
              </p>
            </>
          ) : (
            <p className="max-w-[40ch] text-ash">Point at a square to see its name and price. Click one to book it.</p>
          )}
        </div>
      </div>
      <Elevation
        onHover={(r) => r && setRoom(r)}
        onPick={(r) => {
          setTrip({ type: r.type as StayType, roomId: r.id });
          go("/stay");
        }}
        cell={(r) =>
          isFree(r.id, trip.arrive, trip.leave)
            ? { className: "bg-gold/85 hover:bg-gold-light", label: `${r.called}, free` }
            : { className: "bg-stone", label: `${r.called}, taken`, disabled: true }
        }
      />
    </section>
  );
}

const nextTimes = (hotel: ReturnType<typeof useHotel>, place: Bookable["id"]) =>
  openTimes(hotel, place, hotel.today)
    .filter((t) => t.left)
    .slice(0, 4);

function Evening({ onEnter }: { onEnter: Enter }) {
  const hotel = useHotel();
  const places: [RoomTypeId, Bookable["id"], number][] = [
    ["restaurant", "ember", 1],
    ["skybar", "afterglow", 0],
  ];
  return (
    <section className="border-t border-line">
      <div className={`${wrap} py-24 lg:py-32`}>
        <h2 className={`${h2} max-w-[15ch]`}>Dinner on one, drinks on the roof</h2>
        <div className="mt-14 grid gap-x-6 gap-y-14 lg:grid-cols-2">
          {places.map(([type, place, shot]) => {
            const t = ROOM_TYPES[type];
            const times = nextTimes(hotel, place);
            return (
              <article key={type}>
                <button onClick={() => onEnter(firstRoomOf(type))} aria-label={`Look around ${t.name}`} className="group block w-full">
                  <Picture photo={t.photos[shot]} className="h-[300px] lg:h-[480px]" />
                </button>
                <h3 className="mt-6 font-display text-[30px]">{t.name}</h3>
                <p className="mt-2 max-w-[50ch] leading-relaxed text-ash">{t.description}</p>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {times.length ? (
                    <>
                      <span className="mr-2 text-ash">Free today at</span>
                      {times.map((x) => (
                        <a key={x.time} href="#/dining?book=1" className="rounded-pane border border-line px-3.5 py-2 tabular-nums transition-colors hover:border-gold hover:text-gold-light">
                          {x.time}
                        </a>
                      ))}
                    </>
                  ) : (
                    <a href="#/dining?book=1" className="text-gold-light underline underline-offset-4">
                      Nothing left today. See tomorrow
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Water({ onEnter }: { onEnter: Enter }) {
  const t = ROOM_TYPES.spa;
  return (
    <section className="relative">
      <Picture photo={t.photos[0]} className="h-[440px] lg:h-[84svh]" />
      <div className="absolute inset-0 bg-linear-to-t from-night via-night/20 via-50% to-night/30" />
      <div className={`${wrap} absolute inset-x-0 bottom-0 flex flex-col gap-8 pb-12 lg:flex-row lg:items-end lg:justify-between lg:pb-16`}>
        <h2 className={`${h2} max-w-[13ch]`}>Swim level with the skyline</h2>
        <div className="flex flex-wrap gap-3">
          <a href="#/spa" className={solid}>
            Pool and treatments
          </a>
          <LookAround onClick={() => onEnter(firstRoomOf("spa"))} label="360° view" className={outline} />
        </div>
      </div>
    </section>
  );
}

/** What the guest pages do, shown as the key guests are given. */
function Pocket() {
  const { bookings } = useHotel();
  const mine = bookings.find((b) => b.status === "in" || b.status === "booked");
  const things: [string, string][] = [
    ["Check in early", "From the day before you arrive, without standing at a desk."],
    ["Open your door", "Your key is on the page. It works as soon as you have checked in."],
    ["Set the room", "Lights, warmth and curtains. Turn off the lights and your window goes dark on the tower."],
    ["Ask for things", "Supper, towels or a car. The front desk sees it straight away."],
    ["See the bill", "Every charge as it happens, so leaving takes a minute."],
  ];
  return (
    <section className={`${wrap} grid items-center gap-14 py-24 lg:grid-cols-[1.1fr_1fr] lg:gap-24 lg:py-36`}>
      <div>
        <h2 className={`${h2} max-w-[14ch]`}>Your stay, on one page</h2>
        <dl className="mt-10 border-t border-line">
          {things.map(([k, v]) => (
            <div key={k} className="grid gap-x-8 gap-y-1 border-b border-line py-5 sm:grid-cols-[180px_1fr]">
              <dt className="font-display text-xl text-gold-light">{k}</dt>
              <dd className="leading-relaxed text-ash">{v}</dd>
            </div>
          ))}
        </dl>
        <a href="#/my-stay" className={`${outline} mt-9`}>
          {mine ? "Open my stay" : "See how it works"}
        </a>
      </div>
      <div className="relative mx-auto w-full max-w-[420px]">
        <KeyCard name={mine ? undefined : "Onyx Heron"} roomId={mine?.roomId ?? "deluxe-9-0"} />
      </div>
    </section>
  );
}

export function KeyCard({ roomId, name }: { roomId: string; name?: string }) {
  const room = FLOORS.flatMap((f) => f.rooms).find((r) => r.id === roomId)!;
  const t = ROOM_TYPES[room.type];
  return (
    <div className="relative aspect-[5/7] overflow-hidden rounded-[14px] border border-gold/40 bg-night shadow-[0_40px_80px_-30px_#000]">
      <img src={t.photos[room.type === "deluxe" ? 1 : 0].src} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
      <div className="absolute inset-0 bg-linear-to-b from-night/70 via-transparent to-night" />
      <div className="relative flex h-full flex-col justify-between p-7">
        <span className="font-display text-xl text-gold-light">Aurelia</span>
        <span>
          <span className="block font-display text-[42px] leading-none">{name ?? room.called}</span>
          <span className="mt-3 block text-ivory/80">{whereIs(room)}</span>
        </span>
      </div>
    </div>
  );
}

function Gatherings() {
  const [first, ...rest] = EVENTS;
  const card = (e: (typeof EVENTS)[number], tall: boolean) => (
    <a key={e.id} href={`#/events?for=${e.id}`} className="group block">
      <Picture photo={ROOM_TYPES[e.photo[0] as RoomTypeId].photos[e.photo[1]]} className={tall ? "h-[320px] lg:h-[calc(100%-96px)]" : "h-[240px] lg:h-[200px]"} />
      <span className="mt-4 block font-display text-2xl transition-colors group-hover:text-gold-light">{e.name}</span>
      <span className="mt-1 block text-ash">{e.seats}</span>
    </a>
  );
  return (
    <section className="border-y border-line bg-coal">
      <div className={`${wrap} py-24 lg:py-32`}>
        <div className="grid gap-6 lg:grid-cols-[1fr_440px] lg:items-end">
          <h2 className={`${h2} max-w-[15ch]`}>Take a table, or take the roof</h2>
          <p className={lead}>Four places in the tower can be yours for an evening, from eight people to a hundred and fifty.</p>
        </div>
        <div className="mt-14 grid gap-x-6 gap-y-12 lg:grid-cols-[1.6fr_1fr]">
          {card(first, true)}
          <div className="grid gap-10">{rest.map((e) => card(e, false))}</div>
        </div>
      </div>
    </section>
  );
}

function Questions() {
  const [open, setOpen] = useState(0);
  return (
    <section className={`${wrap} grid gap-12 py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-20 lg:py-32`}>
      <h2 className={`${h2} max-w-[10ch]`}>Before you come</h2>
      <ul className="border-t border-line">
        {QUESTIONS.map(([q, a], i) => {
          const on = i === open;
          return (
            <li key={q} className="border-b border-line">
              <button onClick={() => setOpen(on ? -1 : i)} aria-expanded={on} className="flex w-full items-center justify-between gap-6 py-5 text-left">
                <span className={`font-display text-[22px] leading-snug transition-colors lg:text-[26px] ${on ? "text-gold-light" : ""}`}>{q}</span>
                <Plus size={20} className={`shrink-0 text-gold transition-transform duration-300 ${on ? "rotate-45" : ""}`} />
              </button>
              <div className={`grid transition-[grid-template-rows] duration-300 ${on ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                <p className="max-w-[62ch] overflow-hidden text-[17px] leading-relaxed text-ash" inert={!on}>
                  {a}
                  <span className="block h-6" />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
