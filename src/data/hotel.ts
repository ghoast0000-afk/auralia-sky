import lobbyPano from "../assets/pano-lobby.webp";
import restaurantPano from "../assets/pano-restaurant.webp";
import spaPano from "../assets/pano-spa.webp";
import deluxePano from "../assets/pano-deluxe.webp";
import suitePano from "../assets/pano-suite.webp";
import penthousePano from "../assets/pano-penthouse.webp";
import skybarPano from "../assets/pano-skybar.webp";
import lobbyFlowers from "../assets/lobby-flowers.webp";
import lobbyDesk from "../assets/lobby-desk.webp";
import lobbyLounge from "../assets/lobby-lounge.webp";
import kitchenChefs from "../assets/kitchen-chefs.webp";
import kitchenWindow from "../assets/kitchen-window.webp";
import kitchenCellar from "../assets/kitchen-cellar.webp";
import spaPool from "../assets/spa-pool.webp";
import spaWater from "../assets/spa-water.webp";
import spaLoungers from "../assets/spa-loungers.webp";
import kingBed from "../assets/king-bed.webp";
import kingDesk from "../assets/king-desk.webp";
import kingBath from "../assets/king-bath.webp";
import suiteSofa from "../assets/suite-sofa.webp";
import suiteTable from "../assets/suite-table.webp";
import suiteFire from "../assets/suite-fire.webp";
import homeSofas from "../assets/home-sofas.webp";
import homePiano from "../assets/home-piano.webp";
import homeTable from "../assets/home-table.webp";
import barCounter from "../assets/bar-counter.webp";
import barSofas from "../assets/bar-sofas.webp";
import barSunset from "../assets/bar-sunset.webp";
import { CITY_ROOMS, LEVEL_NAMES, RIVER_ROOMS, TYPE_NAMES } from "./names";

export type RoomTypeId = "lobby" | "restaurant" | "spa" | "deluxe" | "suite" | "penthouse" | "skybar";

export interface Photo {
  src: string;
  alt: string;
}

/** A point of interest in a panorama. u runs across the image, v down it. */
export interface Hotspot {
  u: number;
  v: number;
  label: string;
  note: string;
}

export interface RoomType {
  id: RoomTypeId;
  name: string;
  description: string;
  pano: string;
  photos: [Photo, Photo, Photo];
  /** Where the panorama looks when seen through the window (0..1 across the image). */
  facing: number;
  /** Where a visitor looks on stepping inside. Keep clear of 0 and 1, where the photo's ends meet. */
  arrive?: number;
  size: string;
  capacity: string;
  guests?: number;
  /** Lowest nightly rate. Weekends, season, height and the river side add to it. */
  rate?: number;
  levels: string;
  href: string;
  features: [string, string][];
  spots: Hotspot[];
}

export const ROOM_TYPES: Record<RoomTypeId, RoomType> = {
  lobby: {
    id: "lobby",
    name: TYPE_NAMES.lobby,
    description: "A double-height marble hall with a concierge day and night, and lounge seating along the glass.",
    pano: lobbyPano,
    photos: [
      { src: lobbyFlowers, alt: "Flowers on a bronze table in the marble lobby" },
      { src: lobbyDesk, alt: "The reception desk in dark marble" },
      { src: lobbyLounge, alt: "Lounge seating beside the lobby windows" },
    ],
    facing: 0.5,
    size: "1,200 m²",
    capacity: "Open to all",
    levels: "Ground",
    href: "/tower",
    features: [],
    spots: [
      { u: 0.77, v: 0.5, label: "Reception", note: "Staffed day and night. Rooms are ready from 15:00." },
      { u: 0.46, v: 0.5, label: "The long table", note: "Fresh flowers, changed by hand every few days." },
      { u: 0.13, v: 0.53, label: "The lounge", note: "Coffee and a seat by the glass while your room is made ready." },
    ],
  },
  restaurant: {
    id: "restaurant",
    name: TYPE_NAMES.restaurant,
    description: "Seasonal cooking from an open kitchen, served from breakfast through to late dinner.",
    pano: restaurantPano,
    photos: [
      { src: kitchenChefs, alt: "Chefs at work in the open kitchen" },
      { src: kitchenWindow, alt: "A table by the window with the river at night" },
      { src: kitchenCellar, alt: "A candlelit table beside the wine wall" },
    ],
    facing: 0.5,
    size: "640 m²",
    capacity: "120 seats",
    levels: "Level 1",
    href: "/dining",
    features: [
      ["The kitchen", "Open to the room, so you can watch your dinner come together from most tables."],
      ["The cellar", "A glass wall of bottles beside the dining room, with someone on hand to help you choose."],
      ["Private dining", "A separate table for a family dinner or a small celebration."],
    ],
    spots: [
      { u: 0.5, v: 0.41, label: "The open kitchen", note: "Every plate leaves from here, in full view of the room." },
      { u: 0.67, v: 0.42, label: "The cellar", note: "Ask for something you have not tried before." },
      { u: 0.34, v: 0.55, label: "The round tables", note: "Four seats each, set for breakfast at 06:30 and again at six." },
    ],
  },
  spa: {
    id: "spa",
    name: TYPE_NAMES.spa,
    description: "A heated indoor pool in dark stone, with a sauna, treatment rooms and loungers by the window.",
    pano: spaPano,
    photos: [
      { src: spaPool, alt: "The indoor infinity pool looking out over the city" },
      { src: spaWater, alt: "Water falling from a stone wall into the pool" },
      { src: spaLoungers, alt: "Loungers beside the sauna" },
    ],
    facing: 0.5,
    size: "900 m²",
    capacity: "Hotel guests",
    levels: "Level 2",
    href: "/spa",
    features: [
      ["The pool", "Heated, indoors and level with the skyline, so the water seems to run out into the city."],
      ["Heat", "A glass-walled sauna and a steam room, a few steps from the water."],
      ["Treatments", "Six quiet rooms set back from the pool."],
      ["Gym", "On the same level, with the same view."],
    ],
    spots: [
      { u: 0.5, v: 0.6, label: "The pool", note: "Warm all year, open from 06:00 to 22:00." },
      { u: 0.21, v: 0.5, label: "The waterfall", note: "Stand under it for a minute. It is better than it looks." },
      { u: 0.87, v: 0.47, label: "The sauna", note: "Glass-walled, so you keep the view." },
    ],
  },
  deluxe: {
    id: "deluxe",
    name: TYPE_NAMES.deluxe,
    description: "Dark wood, brass light and a king bed beside the glass, with a black marble bathroom and a freestanding tub.",
    pano: deluxePano,
    photos: [
      { src: kingBed, alt: "A king bed with white linen and brass lamps" },
      { src: kingDesk, alt: "A walnut desk and leather chair by the window" },
      { src: kingBath, alt: "A freestanding bath in black marble" },
    ],
    facing: 0.62,
    arrive: 0.5,
    size: "48 m²",
    capacity: "2 guests",
    guests: 2,
    rate: 320,
    levels: "Levels 3 to 16",
    href: "/rooms/deluxe",
    features: [
      ["Sleep", "A king bed against a fluted wood wall, with a brass lamp on each side."],
      ["Bathe", "A freestanding tub in a black marble bathroom, open to the room or closed off."],
      ["Work", "A walnut desk by the glass, wide enough to spread out on."],
      ["Settle in", "An armchair by the window and coffee in the room."],
    ],
    spots: [
      { u: 0.52, v: 0.51, label: "The bed", note: "A king, with a brass lamp on each side." },
      { u: 0.25, v: 0.44, label: "The window", note: "Floor to ceiling, with curtains that close it off completely." },
      { u: 0.15, v: 0.57, label: "The desk", note: "Walnut, with sockets where you need them." },
      { u: 0.79, v: 0.52, label: "The bath", note: "Freestanding, in black marble." },
    ],
  },
  suite: {
    id: "suite",
    name: TYPE_NAMES.suite,
    description: "A living room with a fireplace, a table for four and a bedroom behind its own door, plus club lounge access.",
    pano: suitePano,
    photos: [
      { src: suiteSofa, alt: "A curved cream sofa in front of the skyline" },
      { src: suiteTable, alt: "A walnut dining table for four" },
      { src: suiteFire, alt: "A marble fireplace with bronze shelves" },
    ],
    facing: 0.03,
    arrive: 0.5,
    size: "96 m²",
    capacity: "3 guests",
    guests: 3,
    rate: 680,
    levels: "Levels 17 to 22",
    href: "/rooms/suite",
    features: [
      ["Living room", "A long curved sofa facing floor-to-ceiling windows."],
      ["Dining", "A walnut table for four, for breakfast in or a working lunch."],
      ["Fireplace", "Set into a wall of black marble, with shelves of books beside it."],
      ["Bedroom", "Behind its own door, with a walk-in closet."],
    ],
    spots: [
      { u: 0.5, v: 0.55, label: "The sofa", note: "Long enough to lie down on, facing the skyline." },
      { u: 0.74, v: 0.53, label: "The fire", note: "Set in black marble. Light it from the bedside or the sofa." },
      { u: 0.2, v: 0.56, label: "The table", note: "Seats four. Breakfast can come up to you." },
      { u: 0.89, v: 0.5, label: "The bedroom", note: "Behind its own door, away from the living room." },
    ],
  },
  penthouse: {
    id: "penthouse",
    name: TYPE_NAMES.penthouse,
    description: "One residence across the whole floor, with a grand piano, a private dining room and glass on all four sides.",
    pano: penthousePano,
    photos: [
      { src: homeSofas, alt: "Two charcoal sofas facing the city at dusk" },
      { src: homePiano, alt: "A grand piano by the windows" },
      { src: homeTable, alt: "A long dining table beneath a brass chandelier" },
    ],
    facing: 0.95,
    arrive: 0.5,
    size: "420 m²",
    capacity: "6 guests",
    guests: 6,
    rate: 4800,
    levels: "Level 23",
    href: "/rooms/penthouse",
    features: [
      ["The whole floor", "No neighbours, and glass on all four sides."],
      ["Grand piano", "By the window, tuned and ready."],
      ["Dining for eight", "A long table under a brass chandelier, with a private chef if you want one."],
      ["Your own lift", "Straight up from the hall to your door."],
    ],
    spots: [
      { u: 0.5, v: 0.56, label: "The salon", note: "Two sofas, one view." },
      { u: 0.19, v: 0.53, label: "The piano", note: "A concert grand. Play it whenever you like, there is nobody next door." },
      { u: 0.89, v: 0.54, label: "The long table", note: "Seats eight, with a chef in the kitchen if you ask." },
    ],
  },
  skybar: {
    id: "skybar",
    name: TYPE_NAMES.skybar,
    description: "An open-air bar on the roof, inside the tower's crown. Come for the last hour of light.",
    pano: skybarPano,
    photos: [
      { src: barCounter, alt: "The rooftop bar lit from below at sunset" },
      { src: barSofas, alt: "Sofas and candles above the city" },
      { src: barSunset, alt: "Sunset over the river from the rooftop" },
    ],
    facing: 0.5,
    size: "520 m²",
    capacity: "150 guests",
    levels: "Rooftop",
    href: "/dining",
    features: [
      ["The bar", "A lit ring in the middle of the roof, open on every side."],
      ["The terrace", "Low sofas and candlelight along the railing."],
      ["The hour", "Sunset. Come a little early and take a seat on the west side."],
    ],
    spots: [
      { u: 0.47, v: 0.5, label: "The bar", note: "Seats all the way round, so nobody has their back to the view." },
      { u: 0.67, v: 0.41, label: "Sunset side", note: "This is where it goes down." },
      { u: 0.86, v: 0.6, label: "The sofas", note: "Blankets come out when the air turns." },
    ],
  },
};

export type StayType = "deluxe" | "suite" | "penthouse";
export const STAY_TYPES: StayType[] = ["deluxe", "suite", "penthouse"];
export const TYPE_ORDER: RoomTypeId[] = ["lobby", "restaurant", "spa", "deluxe", "suite", "penthouse", "skybar"];
export const isStay = (t: string | null | undefined): t is StayType => STAY_TYPES.includes(t as StayType);

export const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Normalised rectangle within the floor plate: [x0, z0, x1, z1]. +z is the river side. */
export type Rect = [number, number, number, number];

export interface Room {
  id: string;
  index: number;
  number: string;
  /** The room's own name, such as "Onyx Heron". */
  called: string;
  type: RoomTypeId;
  floor: number;
  rect: Rect;
  view: "River" | "City" | "All sides";
}

export interface Floor {
  index: number;
  label: string;
  title: string;
  /** The level's own name, such as "Onyx". */
  called: string;
  type: RoomTypeId;
  /** metres */
  height: number;
  width: number;
  depth: number;
  baseY: number;
  isRoof: boolean;
  rooms: Room[];
}

/** All dimensions in metres. */
export const TOWER = { width: 28, depth: 20 };
export const PODIUM = { width: 44, depth: 32 };
export const PODIUM_LEVELS = 3;

/** Depth of a guest room as a share of the floor plate; the rest is the corridor and lift core. */
const ROOM_DEPTH = 0.375;

function buildFloors(): Floor[] {
  const floors: Floor[] = [];
  let y = 0;
  let roomIndex = 0;

  const add = (type: RoomTypeId, label: string, title: string, height: number, perSide = 0) => {
    const index = floors.length;
    const plate = index < PODIUM_LEVELS ? PODIUM : TOWER;
    const layout: { rect: Rect; view: Room["view"]; own: string }[] = [];
    if (!perSide) layout.push({ rect: [0, 0, 1, 1], view: "All sides", own: "" });
    for (let i = 0; i < perSide; i++)
      layout.push({ rect: [i / perSide, 1 - ROOM_DEPTH, (i + 1) / perSide, 1], view: "River", own: RIVER_ROOMS[i] });
    for (let i = 0; i < perSide; i++)
      layout.push({ rect: [i / perSide, 0, (i + 1) / perSide, ROOM_DEPTH], view: "City", own: CITY_ROOMS[i] });
    const called = LEVEL_NAMES[index] ?? title;
    floors.push({
      index,
      label,
      title,
      called,
      type,
      height,
      width: plate.width,
      depth: plate.depth,
      baseY: y,
      isRoof: type === "skybar",
      rooms: layout.map((l, k) => ({
        id: `${type}-${index}-${k}`,
        index: roomIndex++,
        number: perSide ? `${label}${String(k + 1).padStart(2, "0")}` : label,
        called: l.own ? `${called} ${l.own}` : ROOM_TYPES[type].name,
        type,
        floor: index,
        rect: l.rect,
        view: l.view,
      })),
    });
    y += height;
  };

  add("lobby", "G", "Ground floor", 8);
  add("restaurant", "1", "Level 1", 5);
  add("spa", "2", "Level 2", 5.5);
  for (let i = 3; i <= 16; i++) add("deluxe", String(i), `Level ${i}`, 3.6, 4);
  for (let i = 17; i <= 22; i++) add("suite", String(i), `Level ${i}`, 3.9, 2);
  add("penthouse", "23", "Level 23", 5.5);
  add("skybar", "R", "Rooftop", 5);
  return floors;
}

export const FLOORS: Floor[] = buildFloors();
export const ALL_ROOMS: Room[] = FLOORS.flatMap((f) => f.rooms);
export const GUEST_ROOMS: Room[] = ALL_ROOMS.filter((r) => ROOM_TYPES[r.type].rate);
export const ROOF_Y = FLOORS[FLOORS.length - 1].baseY;
export const PODIUM_Y = FLOORS[PODIUM_LEVELS].baseY;

const byId = new Map(ALL_ROOMS.map((r) => [r.id, r]));
export const roomById = (id: string | null | undefined): Room | null => (id ? (byId.get(id) ?? null) : null);

/** A representative room of each type, used when jumping straight to a space. */
export function firstRoomOf(type: RoomTypeId): Room {
  const all = ALL_ROOMS.filter((r) => r.type === type);
  return all[Math.floor(all.length / 2)];
}

/** Whether a room has its own number, as opposed to filling the whole floor. */
export const isNumbered = (room: Room) => FLOORS[room.floor].rooms.length > 1;

/** "Room 903, level 9, river side" */
export function whereIs(room: Room): string {
  const f = FLOORS[room.floor];
  return isNumbered(room) ? `Room ${room.number}, ${f.title.toLowerCase()}, ${room.view.toLowerCase()} side` : f.title;
}
