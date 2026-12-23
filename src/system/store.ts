import { useSyncExternalStore } from "react";
import { ALL_ROOMS, FLOORS, GUEST_ROOMS, ROOM_TYPES, isNumbered, roomById, type Room, type StayType } from "../data/hotel";
import { BOOKABLE, EXTRAS, HELP, ROOM_SERVICE, TAX_PER_GUEST_NIGHT, type Bookable } from "../data/services";
import { addDays, dayOf, isoOf, nightsBetween, todayIso } from "./dates";

/**
 * The hotel's records. Everything a visitor does is kept in this browser and
 * shared live between its tabs. To go live, replace `load`, `save` and the
 * sample generator with calls to a server; the pages only use the functions
 * exported from here.
 */
const KEY = "aurelia.hotel.v2";

export type Status = "booked" | "in" | "out" | "cancelled";
export type Clean = "clean" | "dirty" | "cleaning";
export type Progress = "new" | "doing" | "done";

export interface Charge {
  at: number;
  label: string;
  amount: number;
}
export interface Controls {
  lights: boolean;
  warmth: number;
  curtains: boolean;
  quiet: boolean;
}
export interface Booking {
  ref: string;
  roomId: string;
  first: string;
  last: string;
  email: string;
  guests: number;
  arrive: string;
  leave: string;
  nightly: number[];
  extras: string[];
  status: Status;
  charges: Charge[];
  note?: string;
  controls?: Controls;
  /** Made-up guests that fill the hotel for the demonstration. */
  sample?: boolean;
}
export interface Task {
  id: string;
  at: number;
  roomId?: string;
  who: string;
  label: string;
  detail?: string;
  progress: Progress;
  sample?: boolean;
}
export interface Slot {
  id: string;
  place: Bookable["id"];
  date: string;
  time: string;
  guests: number;
  name: string;
  option?: string;
  ref?: string;
}
export interface Trip {
  arrive: string;
  leave: string;
  guests: number;
  type: StayType;
  roomId: string | null;
  extras: string[];
}
interface State {
  bookings: Booking[];
  /** Changes made to sample bookings. */
  over: Record<string, Partial<Booking>>;
  tasks: Task[];
  progress: Record<string, Progress>;
  slots: Slot[];
  clean: Record<string, { state: Clean; day: string }>;
  floorNames: Record<number, string>;
  roomNames: Record<string, string>;
  trip: Trip;
}
export interface Snapshot extends State {
  today: string;
  all: Booking[];
  jobs: Task[];
}

// ---------------------------------------------------------------- numbers

/** Repeatable pseudo-random number between 0 and 1. */
function chance(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const SEASON = [1, 1, 1.03, 1.06, 1.1, 1.18, 1.2, 1.2, 1.14, 1.08, 1.02, 1.1];

/** What one night in one room costs. */
export function rateFor(room: Room, iso: string): number {
  const base = ROOM_TYPES[room.type].rate ?? 0;
  const d = new Date(iso);
  const day = d.getUTCDay();
  const weekend = day === 5 || day === 6 ? 1.18 : 1;
  const lowest = FLOORS.findIndex((f) => f.type === room.type);
  const height = 1 + (room.floor - lowest) * 0.012;
  const river = room.view === "River" ? 1.09 : 1;
  return Math.max(base, Math.round((base * weekend * SEASON[d.getUTCMonth()] * height * river) / 5) * 5);
}

export const nightlyRates = (room: Room, arrive: string, leave: string) =>
  Array.from({ length: Math.max(0, nightsBetween(arrive, leave)) }, (_, i) => rateFor(room, addDays(arrive, i)));

export function extraLines(extras: string[], guests: number, nights: number) {
  return EXTRAS.filter((e) => extras.includes(e.id)).map((e) => ({
    ...e,
    cost: e.price * (e.per === "guest-night" ? guests * nights : e.per === "guest" ? guests : 1),
  }));
}

/** The full bill for a stay, line by line. */
export function billOf(b: Pick<Booking, "nightly" | "extras" | "guests" | "charges">) {
  const nights = b.nightly.length;
  const room = b.nightly.reduce((a, n) => a + n, 0);
  const extras = extraLines(b.extras, b.guests, nights);
  const tax = TAX_PER_GUEST_NIGHT * b.guests * nights;
  const charges = b.charges.reduce((a, c) => a + c.amount, 0);
  return { nights, room, extras, tax, total: room + tax + charges + extras.reduce((a, e) => a + e.cost, 0) };
}

// ---------------------------------------------------------------- sample guests

const FIRST = "Amara Daniel Ines Tomas Yuki Priya Marcus Lena Omar Clara Mateo Hana Elias Zofia Kwame Nora Luca Mei Farid Greta Ravi Sofia Jonas Aiko Rosa Emil Leila Hugo Ada Pavel".split(" ");
const LAST = "Okafor Lindqvist Moreau Tanaka Haddad Kowalski Mendes Iyer Novak Bergman Rossi Achebe Larsen Petrov Ferrari Nakamura Duarte Khalil Weber Sato Costa Andersen Mbeki Silva Horvat Dubois Park Costello Rahman Vance".split(" ");
const CYCLE = 70;

function sampleBookings(today: string): Booking[] {
  const t = dayOf(today);
  const base = Math.floor(t / CYCLE);
  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  const out: Booking[] = [];
  for (let c = base - 1; c <= base + 3; c++)
    for (const room of GUEST_ROOMS) {
      const end = (c + 1) * CYCLE;
      let day = c * CYCLE + Math.floor(chance(room.index, c, 1) * 3);
      for (let k = 0; day < end - 1; k++) {
        const r = (n: number) => chance(room.index, c, k, n);
        const nights = Math.min(end - day, 1 + Math.floor(Math.pow(r(1), 1.5) * 6));
        const leave = day + nights;
        const lead = day - t;
        // the further ahead, the fewer nights are already sold
        if (leave >= t - 6 && lead < 190 && r(2) > Math.min(0.72, Math.max(0, lead) / 75)) {
          const max = ROOM_TYPES[room.type].guests ?? 2;
          const arrive = isoOf(day);
          const arriving = 13.5 + r(3) * 8;
          const leaving = 7.5 + r(4) * 4.5;
          const status: Status =
            leave < t || (leave === t && hour >= leaving) ? "out" : day < t || (day === t && hour >= arriving) ? "in" : "booked";
          const first = FIRST[Math.floor(r(5) * FIRST.length)];
          const last = LAST[Math.floor(r(6) * LAST.length)];
          out.push({
            ref: `AU-${(c * 512 + room.index).toString(36)}${k.toString(36)}`.toUpperCase(),
            roomId: room.id,
            first,
            last,
            email: `${first}.${last}@example.com`.toLowerCase(),
            guests: 1 + Math.floor(r(7) * max),
            arrive,
            leave: isoOf(leave),
            nightly: nightlyRates(room, arrive, isoOf(leave)),
            extras: EXTRAS.filter((_, i) => r(20 + i) > 0.66).map((e) => e.id),
            status,
            charges: [],
            sample: true,
          });
        }
        day = leave + (r(8) < 0.36 ? 0 : 1 + Math.floor(r(9) * 4));
      }
    }
  return out;
}

/** A trickle of requests through the day, each older one further along. */
function sampleTasks(today: string, all: Booking[]): Task[] {
  const inHouse = all.filter((b) => b.sample && b.status === "in");
  if (!inHouse.length) return [];
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const t = dayOf(today);
  const out: Task[] = [];
  for (let i = 0; i < 60; i++) {
    const at = midnight.getTime() + (i * 24 + chance(t, i, 1) * 24) * 60_000;
    if (at > Date.now()) break;
    if (at < Date.now() - 5 * 3_600_000) continue;
    const b = inHouse[Math.floor(chance(t, i, 2) * inHouse.length)];
    const food = chance(t, i, 3) > 0.5;
    const list = food ? ROOM_SERVICE : HELP;
    const age = (Date.now() - at) / 60_000;
    out.push({
      id: `s${t}-${i}`,
      at,
      roomId: b.roomId,
      who: `${b.first} ${b.last}`,
      label: list[Math.floor(chance(t, i, 4) * list.length)].name,
      progress: age < 18 ? "new" : age < 50 ? "doing" : "done",
      sample: true,
    });
  }
  return out;
}

// ---------------------------------------------------------------- state

const freshTrip = (): Trip => {
  const today = todayIso();
  return { arrive: today, leave: addDays(today, 2), guests: 2, type: "deluxe", roomId: null, extras: ["breakfast"] };
};
const blank = (): State => ({
  bookings: [],
  over: {},
  tasks: [],
  progress: {},
  slots: [],
  clean: {},
  floorNames: {},
  roomNames: {},
  trip: freshTrip(),
});

function load(): State {
  try {
    const s = { ...blank(), ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<State>) };
    if (s.trip.arrive < todayIso()) s.trip = freshTrip();
    return s;
  } catch {
    return blank();
  }
}

const originalFloors = FLOORS.map((f) => f.called);
const originalRooms = new Map(ALL_ROOMS.map((r) => [r.id, r.called]));

function applyNames(s: State) {
  for (const f of FLOORS) {
    f.called = s.floorNames[f.index] || originalFloors[f.index];
    for (const r of f.rooms) {
      const own = originalRooms.get(r.id)!;
      r.called = s.roomNames[r.id] || (isNumbered(r) ? own.replace(originalFloors[f.index], f.called) : own);
    }
  }
}

let sold = new Map<string, Set<number>>();
let snapshot: Snapshot;
const listeners = new Set<() => void>();

function rebuild(state: State) {
  applyNames(state);
  const today = todayIso();
  const mine = state.bookings;
  const taken = new Map<string, Set<number>>();
  const mark = (b: Booking) => {
    if (b.status === "cancelled") return;
    let set = taken.get(b.roomId);
    if (!set) taken.set(b.roomId, (set = new Set()));
    for (let d = dayOf(b.arrive); d < dayOf(b.leave); d++) set.add(d);
  };
  mine.forEach(mark);
  const samples = sampleBookings(today)
    .map((b) => ({ ...b, ...state.over[b.ref] }))
    // a visitor's own booking always wins the room
    .filter((b) => {
      const set = taken.get(b.roomId);
      if (!set) return true;
      for (let d = dayOf(b.arrive); d < dayOf(b.leave); d++) if (set.has(d)) return false;
      return true;
    });
  samples.forEach(mark);
  sold = taken;
  const all = [...mine, ...samples];
  const jobs = [...state.tasks, ...sampleTasks(today, all)]
    .map((j) => ({ ...j, progress: state.progress[j.id] ?? j.progress }))
    .sort((a, b) => b.at - a.at);
  snapshot = { ...state, today, all, jobs };
}

const emit = () => listeners.forEach((l) => l());

function change(fn: (s: State) => void) {
  const { today: _t, all: _a, jobs: _j, ...state } = snapshot;
  const next = structuredClone(state) as State;
  fn(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private windows may refuse storage; the page still works until it is closed
  }
  rebuild(next);
  emit();
}

rebuild(load());
window.addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  rebuild(load());
  emit();
});
// guests arrive, leave and ask for things as the clock moves
window.setInterval(() => {
  if (document.hidden) return;
  rebuild(snapshot);
  emit();
}, 30_000);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useHotel = () => useSyncExternalStore(subscribe, () => snapshot);

// ---------------------------------------------------------------- questions

export const isFree = (roomId: string, arrive: string, leave: string) => {
  const set = sold.get(roomId);
  if (!set) return true;
  for (let d = dayOf(arrive); d < dayOf(leave); d++) if (set.has(d)) return false;
  return true;
};

export const freeRooms = (type: StayType, arrive: string, leave: string) =>
  GUEST_ROOMS.filter((r) => r.type === type && isFree(r.id, arrive, leave));

/** Lowest price for one night of a room type, or null when it is full. */
export function lowestRate(type: StayType, iso: string): number | null {
  const next = addDays(iso, 1);
  let best: number | null = null;
  for (const r of GUEST_ROOMS) {
    if (r.type !== type || !isFree(r.id, iso, next)) continue;
    const p = rateFor(r, iso);
    if (best === null || p < best) best = p;
  }
  return best;
}

/** The booking whose guest is in a room now, or is due today. */
export function occupant(s: Snapshot, roomId: string): Booking | undefined {
  const here = s.all.filter((b) => b.roomId === roomId && b.arrive <= s.today && b.leave >= s.today);
  return here.find((b) => b.status === "in") ?? here.find((b) => b.status === "booked" && b.leave > s.today);
}

export function cleanState(s: Snapshot, roomId: string): Clean {
  const set = s.clean[roomId];
  if (set?.day === s.today) return set.state;
  return s.all.some((b) => b.roomId === roomId && b.leave === s.today && b.status === "out") ? "dirty" : "clean";
}

/** Times still open at a restaurant, bar or spa. */
export function openTimes(s: Snapshot, place: Bookable["id"], date: string) {
  const b = BOOKABLE[place];
  const now = new Date();
  const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return b.slots.map((time, i) => {
    const day = dayOf(date);
    const busy = Math.floor(Math.pow(chance(day, i, place.length, b.capacity), 0.55) * (b.capacity + 1.6));
    const mine = s.slots.filter((x) => x.place === place && x.date === date && x.time === time).length;
    const past = date < s.today || (date === s.today && time <= clock);
    return { time, left: past ? 0 : Math.max(0, b.capacity - busy - mine) };
  });
}

// ---------------------------------------------------------------- actions

const code = () => {
  const set = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => set[v % set.length]).join("");
};

export const setTrip = (t: Partial<Trip>) =>
  change((s) => {
    Object.assign(s.trip, t);
    if (s.trip.leave <= s.trip.arrive) s.trip.leave = addDays(s.trip.arrive, 1);
    if (t.type && roomById(s.trip.roomId)?.type !== t.type) s.trip.roomId = null;
    const max = ROOM_TYPES[s.trip.type].guests ?? 2;
    // a bigger party moves up to a room that fits
    if (s.trip.guests > max) {
      const fits = (["deluxe", "suite", "penthouse"] as StayType[]).find((x) => (ROOM_TYPES[x].guests ?? 2) >= s.trip.guests);
      if (t.guests && fits) {
        s.trip.type = fits;
        s.trip.roomId = null;
      } else s.trip.guests = max;
    }
    if (s.trip.roomId && !isFree(s.trip.roomId, s.trip.arrive, s.trip.leave)) s.trip.roomId = null;
  });

export function book(guest: { first: string; last: string; email: string; note: string }): string | null {
  const { trip } = snapshot;
  const room = roomById(trip.roomId);
  if (!room || !isFree(room.id, trip.arrive, trip.leave)) return null;
  const ref = `AU-${code()}`;
  change((s) => {
    s.bookings.unshift({
      ref,
      roomId: room.id,
      ...guest,
      guests: trip.guests,
      arrive: trip.arrive,
      leave: trip.leave,
      nightly: nightlyRates(room, trip.arrive, trip.leave),
      extras: trip.extras,
      status: "booked",
      charges: [],
      controls: { lights: true, warmth: 21, curtains: true, quiet: false },
    });
    s.trip = freshTrip();
  });
  return ref;
}

const edit = (ref: string, fn: (b: Partial<Booking>) => void) =>
  change((s) => {
    const own = s.bookings.find((b) => b.ref === ref);
    if (own) fn(own);
    else fn((s.over[ref] ??= {}));
  });

export const setStatus = (ref: string, status: Status) => {
  const b = snapshot.all.find((x) => x.ref === ref);
  edit(ref, (x) => (x.status = status));
  if (b && status === "out") setClean(b.roomId, "dirty");
};
export const setControls = (ref: string, c: Partial<Controls>) =>
  edit(ref, (b) => (b.controls = { lights: true, warmth: 21, curtains: true, quiet: false, ...b.controls, ...c }));

export const moveRoom = (ref: string, roomId: string) => edit(ref, (b) => (b.roomId = roomId));

/** Sends a request to the front desk and, if it costs something, adds it to the bill. */
export function ask(b: Booking, label: string, amount = 0, detail?: string) {
  const id = code();
  change((s) => {
    s.tasks.unshift({ id, at: Date.now(), roomId: b.roomId, who: `${b.first} ${b.last}`, label, detail, progress: "new" });
    if (amount) s.bookings.find((x) => x.ref === b.ref)?.charges.push({ at: Date.now(), label, amount });
  });
}

export const enquire = (who: string, label: string, detail: string) =>
  change((s) => void s.tasks.unshift({ id: code(), at: Date.now(), who, label, detail, progress: "new" }));

export const setProgress = (id: string, p: Progress) => change((s) => void (s.progress[id] = p));

export const setClean = (roomId: string, state: Clean) => change((s) => void (s.clean[roomId] = { state, day: todayIso() }));

export const reserve = (slot: Omit<Slot, "id">, price = 0) =>
  change((s) => {
    s.slots.push({ ...slot, id: code() });
    const stay = s.bookings.find((b) => b.ref === slot.ref);
    if (stay && price) stay.charges.push({ at: Date.now(), label: slot.option ?? BOOKABLE[slot.place].title, amount: price });
  });
export const release = (id: string) =>
  change((s) => {
    const slot = s.slots.find((x) => x.id === id);
    s.slots = s.slots.filter((x) => x.id !== id);
    const stay = s.bookings.find((b) => b.ref === slot?.ref);
    const i = stay?.charges.findIndex((c) => c.label === slot?.option) ?? -1;
    if (stay && slot?.option && i >= 0) stay.charges.splice(i, 1);
  });

export const renameFloor = (index: number, name: string) =>
  change((s) => {
    if (name.trim()) s.floorNames[index] = name.trim();
    else delete s.floorNames[index];
  });
export const renameRoom = (id: string, name: string) =>
  change((s) => {
    if (name.trim()) s.roomNames[id] = name.trim();
    else delete s.roomNames[id];
  });

export const startOver = () => change((s) => void Object.assign(s, blank()));
