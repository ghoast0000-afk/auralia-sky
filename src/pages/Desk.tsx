import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import Elevation from "../components/Elevation";
import { field, h3, small, wrap } from "../components/ui";
import { FLOORS, GUEST_ROOMS, ROOM_TYPES, STAY_TYPES, isNumbered, money, roomById, whereIs, type Room } from "../data/hotel";
import { BOOKABLE } from "../data/services";
import { go } from "../router";
import { addDays, longDate, plural, shortDate, timeOf } from "../system/dates";
import {
  billOf,
  cleanState,
  isFree,
  moveRoom,
  occupant,
  rateFor,
  renameFloor,
  renameRoom,
  setClean,
  setProgress,
  setStatus,
  startOver,
  useHotel,
  type Booking,
  type Clean,
  type Progress,
  type Snapshot,
} from "../system/store";

const TABS = ["Today", "Rooms", "Bookings", "Requests", "Names"] as const;
type Tab = (typeof TABS)[number];
const STATUS: Record<Booking["status"], string> = { booked: "Expected", in: "In house", out: "Left", cancelled: "Cancelled" };

export default function Desk({ tab }: { tab: string | null }) {
  const hotel = useHotel();
  const now: Tab = TABS.find((t) => t.toLowerCase() === tab) ?? "Today";
  const open = hotel.jobs.filter((j) => j.progress === "new").length;
  return (
    <div className={`${wrap} pt-28 pb-24 lg:pt-32`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[40px] leading-tight lg:text-[52px]">Front desk</h1>
          <p className="mt-1 text-ash">{longDate(hotel.today)}. Most guests here are samples, and your own bookings appear among them.</p>
        </div>
        <button onClick={() => window.confirm("Remove your bookings, orders and new names from this browser?") && startOver()} className={small}>
          Start over
        </button>
      </div>
      <nav aria-label="Front desk" className="mt-8 flex gap-7 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <a
            key={t}
            href={`#/desk?tab=${t.toLowerCase()}`}
            aria-current={t === now ? "page" : undefined}
            className={`-mb-px border-b-2 pb-3 text-[17px] whitespace-nowrap transition-colors ${t === now ? "border-gold text-gold-light" : "border-transparent text-ash hover:text-ivory"}`}
          >
            {t}
            {t === "Requests" && open > 0 && <span className="ml-2 rounded-full bg-gold px-2 py-0.5 text-[13px] font-medium text-night tabular-nums">{open}</span>}
          </a>
        ))}
      </nav>
      <div className="mt-10">
        {now === "Today" && <Today hotel={hotel} />}
        {now === "Rooms" && <RoomBoard hotel={hotel} />}
        {now === "Bookings" && <Bookings hotel={hotel} />}
        {now === "Requests" && <Requests hotel={hotel} />}
        {now === "Names" && <Names />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- today

function Today({ hotel }: { hotel: Snapshot }) {
  const t = hotel.today;
  const tonight = hotel.all.filter((b) => b.status !== "cancelled" && b.status !== "out" && b.arrive <= t && b.leave > t);
  const arrivals = hotel.all.filter((b) => b.arrive === t && b.status !== "cancelled");
  const departures = hotel.all.filter((b) => b.leave === t && b.status !== "cancelled" && b.arrive < t);
  const income = tonight.reduce((a, b) => a + rateFor(roomById(b.roomId)!, t), 0);
  const guests = tonight.reduce((a, b) => a + b.guests, 0);
  const slots = hotel.slots.filter((s) => s.date === t);
  const numbers: [string, string, string][] = [
    [`${Math.round((tonight.length / GUEST_ROOMS.length) * 100)}%`, "Full tonight", `${tonight.length} of ${GUEST_ROOMS.length} rooms`],
    [String(arrivals.filter((b) => b.status === "booked").length), "Still to arrive", `${arrivals.length} arriving today`],
    [String(departures.filter((b) => b.status === "in").length), "Still to leave", `${departures.length} leaving today`],
    [String(guests), "Guests tonight", "Across every level"],
    [money(income), "Rooms tonight", `${money(income / Math.max(1, tonight.length))} on average`],
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-8 lg:grid-cols-5">
        {numbers.map(([n, label, note]) => (
          <div key={label} className="border-t border-gold/50 pt-4">
            <dt>{label}</dt>
            <dd className="mt-1 text-[36px] leading-none font-medium text-gold-light tabular-nums">{n}</dd>
            <dd className="mt-2 text-[15px] text-ash">{note}</dd>
          </div>
        ))}
      </dl>
      <Week hotel={hotel} />
      <div className="mt-16 grid gap-14 lg:grid-cols-2 lg:gap-16">
        <People title="Arriving" list={arrivals.filter((b) => b.status === "booked")} action="Check in" act={(b) => setStatus(b.ref, "in")} none="Everyone due today has arrived." />
        <People title="Leaving" list={departures.filter((b) => b.status === "in")} action="Check out" act={(b) => setStatus(b.ref, "out")} none="Everyone due to leave has gone." />
      </div>
      {slots.length > 0 && (
        <section className="mt-16">
          <h2 className={h3}>Tables and treatments booked here today</h2>
          <ul className="mt-5 border-t border-line">
            {slots.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-x-6 border-b border-line py-3">
                <span>
                  {s.time}, {BOOKABLE[s.place].title}
                </span>
                <span className="text-ash">
                  {s.name}, {s.option ?? `for ${s.guests}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** How full the next two weeks are. */
function Week({ hotel }: { hotel: Snapshot }) {
  const days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = addDays(hotel.today, i);
        const next = addDays(d, 1);
        return { d, full: GUEST_ROOMS.filter((r) => !isFree(r.id, d, next)).length / GUEST_ROOMS.length };
      }),
    [hotel],
  );
  return (
    <section className="mt-16">
      <h2 className={h3}>The next two weeks</h2>
      <ol className="mt-6 flex h-[190px] items-end gap-1.5 sm:gap-3">
        {days.map(({ d, full }, i) => (
          <li key={d} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
            <span className="text-[14px] tabular-nums">{Math.round(full * 100)}%</span>
            <span className={`mt-1.5 block ${i === 0 ? "bg-gold" : "bg-gold/35"}`} style={{ height: `${full * 118}px` }} />
            <span className="mt-2 truncate text-[14px] text-ash">{i === 0 ? "Today" : shortDate(d).split(" ").slice(0, 2).join(" ")}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function People({ title, list, action, act, none }: { title: string; list: Booking[]; action: string; act: (b: Booking) => void; none: string }) {
  return (
    <section>
      <h2 className={h3}>{title}</h2>
      {list.length ? (
        <ul className="mt-5 max-h-[460px] overflow-y-auto border-t border-line">
          {list.map((b) => (
            <li key={b.ref} className="flex items-center justify-between gap-4 border-b border-line py-3">
              <span className="min-w-0">
                <span className="block truncate">
                  {b.first} {b.last}
                  {!b.sample && <Yours />}
                </span>
                <span className="block truncate text-[15px] text-ash">
                  {roomById(b.roomId)?.called}, {plural(b.guests, "guest")}, {plural(b.nightly.length, "night")}
                </span>
              </span>
              <button onClick={() => act(b)} className={small}>
                {action}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 border-t border-line pt-4 text-ash">{none}</p>
      )}
    </section>
  );
}

const Yours = () => <span className="ml-2 text-[15px] text-gold">booked by you</span>;

// ---------------------------------------------------------------- rooms

const KIND = {
  in: ["In house", "bg-gold/70 text-night hover:bg-gold"],
  due: ["Arriving today", "bg-gold/22 text-gold-light hover:bg-gold/40"],
  dirty: ["To clean", "bg-clay/35 hover:bg-clay/55"],
  cleaning: ["Being cleaned", "bg-clay/15 text-clay hover:bg-clay/30"],
  clean: ["Free and ready", "bg-stone text-ash hover:bg-line"],
} as const;

function kindOf(hotel: Snapshot, room: Room): keyof typeof KIND {
  const b = occupant(hotel, room.id);
  if (b?.status === "in") return "in";
  const c = cleanState(hotel, room.id);
  if (c !== "clean") return c;
  return b ? "due" : "clean";
}

function RoomBoard({ hotel }: { hotel: Snapshot }) {
  const [id, setId] = useState<string>(() => hotel.bookings.find((b) => b.status === "in" || b.status === "booked")?.roomId ?? GUEST_ROOMS[0].id);
  const kinds = useMemo(() => new Map(GUEST_ROOMS.map((r) => [r.id, kindOf(hotel, r)])), [hotel]);
  const room = roomById(id)!;
  return (
    <div className="grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
      <div>
        <ul className="mb-7 flex flex-wrap gap-x-6 gap-y-2">
          {Object.entries(KIND).map(([k, [label, cls]]) => (
            <li key={k} className="flex items-center gap-2 text-[15px]">
              <span className={`size-3.5 rounded-[1px] ${cls}`} />
              {label}
              <span className="text-ash tabular-nums">{[...kinds.values()].filter((v) => v === k).length}</span>
            </li>
          ))}
        </ul>
        <Elevation
          numbers
          onPick={(r) => setId(r.id)}
          cell={(r) => {
            const [label, cls] = KIND[kinds.get(r.id)!];
            return { className: `${cls} ${r.id === id ? "outline-2 outline-offset-1 outline-ivory" : ""}`, label: `${r.called}, ${label.toLowerCase()}` };
          }}
        />
      </div>
      <RoomCard hotel={hotel} room={room} />
    </div>
  );
}

function RoomCard({ hotel, room }: { hotel: Snapshot; room: Room }) {
  const b = occupant(hotel, room.id);
  const clean = cleanState(hotel, room.id);
  const next = hotel.all
    .filter((x) => x.roomId === room.id && x.arrive > hotel.today && x.status === "booked")
    .sort((a, c) => a.arrive.localeCompare(c.arrive))
    .slice(0, 3);
  const options = b ? GUEST_ROOMS.filter((r) => r.type === room.type && r.id !== room.id && isFree(r.id, b.arrive < hotel.today ? hotel.today : b.arrive, b.leave)) : [];
  return (
    <aside className="lg:sticky lg:top-28 lg:self-start">
      <img src={ROOM_TYPES[room.type].photos[0].src} alt="" className="h-48 w-full object-cover" />
      <h2 className="mt-5 font-display text-[32px] leading-tight text-gold-light">{room.called}</h2>
      <p className="mt-1 text-ash">
        {whereIs(room)}. {money(rateFor(room, hotel.today))} tonight.
      </p>

      {b ? (
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-[18px]">
            {b.first} {b.last}
            {!b.sample && <Yours />}
          </p>
          <p className="mt-1 text-ash">
            {shortDate(b.arrive)} to {shortDate(b.leave)}, {plural(b.guests, "guest")}, bill {money(billOf(b).total)}
          </p>
          {b.note && <p className="mt-2 border-l-2 border-gold pl-3">{b.note}</p>}
          {b.controls?.quiet && b.status === "in" && <p className="mt-2 text-clay">Do not disturb</p>}
          <div className="mt-4 flex flex-wrap gap-2.5">
            {b.status === "booked" && (
              <button onClick={() => setStatus(b.ref, "in")} className={small}>
                Check in
              </button>
            )}
            {b.status === "in" && (
              <button onClick={() => setStatus(b.ref, "out")} className={small}>
                Check out
              </button>
            )}
            {options.length > 0 && (
              <select value="" aria-label="Move this guest to another room" onChange={(e) => e.target.value && moveRoom(b.ref, e.target.value)} className="rounded-pane border border-line bg-night px-3 text-[15px]">
                <option value="">Move to another room</option>
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.number} {r.called}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-6 border-t border-line pt-5">Nobody is staying here tonight.</p>
      )}

      <div className="mt-6 border-t border-line pt-5">
        <p>Housekeeping</p>
        <div className="mt-3 flex" role="group" aria-label="Housekeeping">
          {(["dirty", "cleaning", "clean"] as Clean[]).map((c) => (
            <button
              key={c}
              aria-pressed={clean === c}
              onClick={() => setClean(room.id, c)}
              className={`flex-1 border border-line py-2.5 text-[15px] transition-colors not-first:-ml-px ${clean === c ? "relative border-gold bg-gold/15 text-gold-light" : "text-ash hover:text-ivory"}`}
            >
              {c === "dirty" ? "To clean" : c === "cleaning" ? "Cleaning" : "Ready"}
            </button>
          ))}
        </div>
      </div>

      {next.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <p>Coming up</p>
          <ul className="mt-2 text-ash">
            {next.map((n) => (
              <li key={n.ref} className="flex justify-between gap-4 py-1">
                <span className="truncate">
                  {n.first} {n.last}
                </span>
                <span className="shrink-0">
                  {shortDate(n.arrive)}, {plural(n.nightly.length, "night")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button onClick={() => go(`/tower?room=${room.id}`)} className={`${small} mt-6`}>
        Show it on the tower
      </button>
    </aside>
  );
}

// ---------------------------------------------------------------- bookings

function Bookings({ hotel }: { hotel: Snapshot }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<Booking["status"] | "all">("all");
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return hotel.all
      .filter((b) => (only === "all" ? b.leave >= hotel.today || !b.sample : b.status === only))
      .filter((b) => {
        const r = roomById(b.roomId)!;
        const text = `${b.first} ${b.last} ${b.ref} ${r.called} ${r.number}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => Number(!!a.sample) - Number(!!b.sample) || a.arrive.localeCompare(b.arrive));
  }, [hotel, q, only]);
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-[260px] flex-1">
          <span className="sr-only">Find a booking</span>
          <Search size={18} className="absolute top-1/2 left-4 -translate-y-1/2 text-ash" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Guest, room or reference" className={`${field} pl-11`} />
        </label>
        <select aria-label="Show" value={only} onChange={(e) => setOnly(e.target.value as typeof only)} className={`${field} w-auto`}>
          <option value="all">Now and coming</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-4 text-ash">{plural(list.length, "booking")}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[860px] text-left">
          <thead className="border-b border-line text-ash">
            <tr>
              {["Guest", "Room", "Arrive", "Leave", "Guests", "Bill", "Status"].map((h) => (
                <th key={h} className={`py-3 pr-4 font-normal ${h === "Bill" ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(0, 80).map((b) => (
              <tr key={b.ref} className="border-b border-line/70">
                <td className="py-3 pr-4">
                  {b.first} {b.last}
                  {!b.sample && <Yours />}
                  <span className="block text-[15px] text-ash">{b.ref}</span>
                </td>
                <td className="py-3 pr-4">
                  {roomById(b.roomId)?.called}
                  <span className="block text-[15px] text-ash">{ROOM_TYPES[roomById(b.roomId)!.type].name}</span>
                </td>
                <td className="py-3 pr-4 whitespace-nowrap">{shortDate(b.arrive)}</td>
                <td className="py-3 pr-4 whitespace-nowrap">{shortDate(b.leave)}</td>
                <td className="py-3 pr-4 tabular-nums">{b.guests}</td>
                <td className="py-3 pr-4 text-right tabular-nums">{money(billOf(b).total)}</td>
                <td className={`py-3 pr-4 ${b.status === "in" ? "text-gold-light" : b.status === "booked" ? "" : "text-ash"}`}>{STATUS[b.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > 80 && <p className="mt-4 text-ash">Showing the first 80. Search to narrow it down.</p>}
      {list.length === 0 && <p className="mt-4">Nothing matches. Try a last name or a room number.</p>}
    </>
  );
}

// ---------------------------------------------------------------- requests

function Requests({ hotel }: { hotel: Snapshot }) {
  const columns: [Progress, string, Progress | null, string][] = [
    ["new", "Just in", "doing", "Start"],
    ["doing", "In hand", "done", "Done"],
    ["done", "Finished", null, ""],
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-3 lg:gap-8">
      {columns.map(([p, title, next, label]) => {
        const list = hotel.jobs.filter((j) => j.progress === p);
        return (
          <section key={p}>
            <h2 className={h3}>
              {title} <span className="ml-1 font-sans text-[22px] text-ash tabular-nums">{list.length}</span>
            </h2>
            <ul className="mt-5 border-t border-line">
              {list.slice(0, 12).map((j) => {
                const r = roomById(j.roomId);
                return (
                  <li key={j.id} className="flex items-start justify-between gap-4 border-b border-line py-4">
                    <span className="min-w-0">
                      <span className="block text-[17px]">{j.label}</span>
                      {j.detail && <span className="block">{j.detail}</span>}
                      <span className="block text-[15px] text-ash">
                        {r ? `${r.called}, ${isNumbered(r) ? r.number : r.view.toLowerCase()}. ` : ""}
                        {j.who}, {timeOf(j.at)}
                        {!j.sample && <Yours />}
                      </span>
                    </span>
                    {next && (
                      <button onClick={() => setProgress(j.id, next)} className={small}>
                        {label}
                      </button>
                    )}
                  </li>
                );
              })}
              {!list.length && <li className="py-4 text-ash">Nothing here.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- names

function Names() {
  const [floor, setFloor] = useState(9);
  const f = FLOORS[floor];
  return (
    <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
      <section>
        <h2 className={h3}>Levels</h2>
        <p className="mt-2 max-w-[48ch] text-ash">Type a new name and press Enter. It changes everywhere: the site, the tower and every booking.</p>
        <ul className="mt-6 border-t border-line">
          {[...FLOORS].reverse().map((x) => (
            <li key={x.index} className={`flex items-center gap-3 border-b border-line pr-1 ${x.index === floor ? "bg-gold/10" : ""}`}>
              <span className="w-9 pl-2 text-ash tabular-nums">{x.label}</span>
              <Rename key={x.called} value={x.called} label={`Name of ${x.title}`} onSave={(n) => renameFloor(x.index, n)} onFocus={() => setFloor(x.index)} />
              <span className="shrink-0 pr-2 text-[15px] text-ash">{ROOM_TYPES[x.type].name}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="lg:sticky lg:top-28 lg:self-start">
        <h2 className={h3}>Rooms on {f.called}</h2>
        {STAY_TYPES.includes(f.type as never) ? (
          <ul className="mt-6 border-t border-line">
            {f.rooms.map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-b border-line">
                <span className="w-14 text-ash tabular-nums">{r.number}</span>
                <Rename key={r.called} value={r.called} label={`Name of room ${r.number}`} onSave={(n) => renameRoom(r.id, n)} />
                <span className="shrink-0 text-[15px] text-ash">{r.view === "All sides" ? r.view : `${r.view} side`}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-ash">There are no guest rooms on this level. Choose one from 3 to 23.</p>
        )}
        <p className="mt-5 max-w-[48ch] text-ash">Clear a name and press Enter to bring back the original.</p>
      </section>
    </div>
  );
}

function Rename({ value, label, onSave, onFocus }: { value: string; label: string; onSave: (n: string) => void; onFocus?: () => void }) {
  const [text, setText] = useState(value);
  return (
    <input
      aria-label={label}
      value={text}
      maxLength={28}
      onFocus={onFocus}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onSave(text)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(value);
      }}
      className="min-w-0 flex-1 rounded-pane bg-transparent py-2.5 font-display text-[21px] hover:text-gold-light focus:bg-night focus:px-3 focus:outline-1 focus:outline-gold"
    />
  );
}
