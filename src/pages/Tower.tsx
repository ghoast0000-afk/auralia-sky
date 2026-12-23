import { ArrowLeft, DoorOpen, Footprints, Orbit, Plane } from "lucide-react";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import FloorPlan from "../components/FloorPlan";
import { outline, solid } from "../components/ui";
import { FLOORS, ROOM_TYPES, firstRoomOf, isStay, money, roomById, whereIs, type Room, type StayType } from "../data/hotel";
import { go } from "../router";
import { addDays, plural, shortDate, todayIso } from "../system/dates";
import { isFree, nightlyRates, setTrip, useHotel } from "../system/store";
import { DUSK, clockText, phaseOf } from "../three/daylight";
import type { MoveMode } from "../three/roam";
import type { LiveState, TowerScene } from "../three/TowerScene";

/** The scene reports here many times a second without re-rendering the whole site. */
export interface TowerBus {
  tick?: (s: LiveState) => void;
  move?: (m: MoveMode) => void;
  keys?: (held: string[]) => void;
}

const LEVELS = [...FLOORS].reverse();
const MODES = [
  ["orbit", "Orbit", Orbit],
  ["fly", "Fly", Plane],
  ["walk", "Walk", Footprints],
] as const;

export default function Tower({
  scene,
  ready,
  failed,
  bus,
  floor,
  onFloor,
  query,
  onEnter,
}: {
  scene: TowerScene | null;
  ready: boolean;
  failed: boolean;
  bus: MutableRefObject<TowerBus>;
  floor: number | null;
  onFloor: (i: number | null) => void;
  query: URLSearchParams;
  onEnter: (room: Room) => void;
}) {
  const { trip } = useHotel();
  const [state, setState] = useState<LiveState>({ hour: DUSK, height: 60, heading: 0, atDoor: false });
  const [move, setMove] = useState<MoveMode>("orbit");
  const [held, setHeld] = useState<string[]>([]);
  const [live, setLive] = useState(false);
  const [quality, setQuality] = useState<"high" | "balanced" | "fast">("high");
  const [showFree, setShowFree] = useState(query.get("free") === "1");
  const [room, setRoom] = useState<Room | null>(null);
  const sliding = useRef(false);

  useEffect(() => {
    const b = bus.current;
    b.tick = (s) =>
      setState((p) => (sliding.current || (Math.abs(p.hour - s.hour) < 0.004 && p.atDoor === s.atDoor) ? p : s));
    b.move = setMove;
    b.keys = setHeld;
    return () => {
      b.tick = b.move = b.keys = undefined;
    };
  }, [bus]);

  useEffect(() => scene?.setPick(showFree), [scene, showFree, ready]);

  // links can open the tower on a level or a room
  const wantedRoom = query.get("room");
  const wantedLevel = query.get("level");
  useEffect(() => {
    if (!ready || !scene) return;
    const r = roomById(wantedRoom);
    const level = r ? r.floor : wantedLevel !== null && FLOORS[Number(wantedLevel)] ? Number(wantedLevel) : null;
    if (level === null) return;
    onFloor(level);
    scene.focusFloor(level);
    if (r) {
      setRoom(r);
      scene.setSelected(r);
    }
  }, [ready, scene, wantedRoom, wantedLevel, onFloor]);

  const pickFloor = (i: number | null) => {
    onFloor(i);
    setRoom(null);
    scene?.setHovered(null);
    scene?.setSelected(null);
    scene?.focusFloor(i);
  };
  const pickRoom = (r: Room) => {
    setRoom(r);
    scene?.setSelected(r);
  };
  const goHour = (h: number | null, jump = false) => {
    setLive(h === null);
    scene?.setHour(h, jump);
  };

  const f = floor === null ? null : FLOORS[floor];
  const shown = room ?? (f && f.rooms.length === 1 ? f.rooms[0] : null);
  const stay = shown && isStay(shown.type);
  const nights = shown && stay ? nightlyRates(shown, trip.arrive, trip.leave) : [];
  const free = shown && stay ? isFree(shown.id, trip.arrive, trip.leave) : false;
  const roaming = move !== "orbit";
  const pill = "rounded-pane bg-night/88 backdrop-blur-md";

  return (
    <section className="pointer-events-none relative h-svh min-h-[620px]">
      <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-night/80 to-transparent" />
      <h1 className="sr-only">The tower</h1>

      {!ready && (
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-ash lg:pr-[400px]">
          {failed ? "The 3D tower needs WebGL, which this browser has turned off. You can still choose a level here." : "Preparing the tower"}
        </p>
      )}

      {!roaming && (
        <aside aria-label="Levels" className={`${pill} pointer-events-auto absolute inset-x-3 bottom-3 z-20 flex h-[44vh] flex-col overflow-hidden lg:inset-x-auto lg:top-[88px] lg:right-6 lg:bottom-6 lg:h-auto lg:w-[400px]`}>
          <div className="border-b border-line px-5 py-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span>Light up the free rooms</span>
              <input type="checkbox" checked={showFree} onChange={(e) => setShowFree(e.target.checked)} className="size-5 accent-[#cba65e]" />
            </label>
            {showFree && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <input aria-label="Arrive" type="date" min={todayIso()} value={trip.arrive} onChange={(e) => e.target.value && setTrip({ arrive: e.target.value })} className="h-10 min-w-0 rounded-pane border border-line bg-night px-3 text-[15px]" />
                <input aria-label="Leave" type="date" min={addDays(trip.arrive, 1)} value={trip.leave} onChange={(e) => e.target.value && setTrip({ leave: e.target.value })} className="h-10 min-w-0 rounded-pane border border-line bg-night px-3 text-[15px]" />
              </div>
            )}
          </div>

          {f ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5 lg:p-6">
              <button onClick={() => pickFloor(null)} className="flex items-center gap-2 self-start text-[15px] text-ash transition-colors hover:text-gold-light">
                <ArrowLeft size={16} />
                All levels
              </button>
              <h2 className="mt-4 font-display text-[36px] leading-none text-gold-light">{f.called}</h2>
              <p className="mt-2 text-ash">
                {f.title}
                {ROOM_TYPES[f.type].name !== f.called && `, ${ROOM_TYPES[f.type].name}`}
              </p>
              {f.rooms.length > 1 && (
                <div className="mt-6">
                  <p className="mb-1.5 text-center text-[14px] text-ash">City</p>
                  <FloorPlan
                    floor={f}
                    chosen={room}
                    taken={(r) => !isFree(r.id, trip.arrive, trip.leave)}
                    onHover={(r) => scene?.setHovered(r)}
                    onPick={pickRoom}
                  />
                  <p className="mt-1.5 text-center text-[14px] text-ash">River</p>
                </div>
              )}
              {shown ? (
                <div className="mt-6 flex flex-1 flex-col">
                  {f.rooms.length > 1 && <p className="font-display text-[28px] leading-tight">{shown.called}</p>}
                  {f.rooms.length > 1 && <p className="mt-1 text-ash">{whereIs(shown)}</p>}
                  {f.rooms.length === 1 && <p className="leading-relaxed text-ivory/90">{ROOM_TYPES[f.type].description}</p>}
                  {stay && (
                    <p className="mt-4 leading-relaxed">
                      {free
                        ? `Free from ${shortDate(trip.arrive)} to ${shortDate(trip.leave)}: ${money(nights.reduce((a, b) => a + b, 0))} for ${plural(nights.length, "night")}.`
                        : `Taken between ${shortDate(trip.arrive)} and ${shortDate(trip.leave)}.`}
                    </p>
                  )}
                  <div className="mt-auto grid gap-3 pt-6">
                    <button onClick={() => onEnter(shown)} className={solid}>
                      Step inside
                    </button>
                    {stay && free && (
                      <button
                        onClick={() => {
                          setTrip({ type: shown.type as StayType, roomId: shown.id });
                          go("/stay");
                        }}
                        className={outline}
                      >
                        Book {shown.called}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-6 text-ash">Choose a room on the plan, or click its window.</p>
              )}
            </div>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {LEVELS.map((l) => (
                <li key={l.index}>
                  <button
                    onClick={() => pickFloor(l.index)}
                    onPointerEnter={() => l.rooms.length === 1 && scene?.setHovered(l.rooms[0])}
                    onPointerLeave={() => scene?.setHovered(null)}
                    className="group flex w-full items-baseline gap-4 border-b border-line/60 px-5 py-2.5 text-left transition-colors hover:bg-gold/10"
                  >
                    <span className="w-6 text-ash tabular-nums">{l.label}</span>
                    <span className="flex-1 font-display text-[21px] group-hover:text-gold-light">{l.called}</span>
                    <span className="text-[15px] text-ash">{ROOM_TYPES[l.type].name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      )}

      {ready && (
        <div className={`${pill} pointer-events-auto absolute inset-x-3 top-[84px] z-20 p-3 lg:inset-x-auto lg:top-auto lg:bottom-6 lg:left-6 lg:w-[430px] lg:p-4`}>
          <div className="flex items-center gap-4">
            <p className="w-[104px] shrink-0">
              <span className="block text-[26px] leading-none tabular-nums">{clockText(state.hour)}</span>
              <span className="mt-1 block text-[14px] text-ash">{phaseOf(state.hour)}</span>
            </p>
            <input
              type="range"
              min={0}
              max={23.98}
              step={0.02}
              value={state.hour}
              aria-label="Time of day"
              aria-valuetext={clockText(state.hour)}
              onPointerDown={() => (sliding.current = true)}
              onPointerUp={() => (sliding.current = false)}
              onPointerCancel={() => (sliding.current = false)}
              onChange={(e) => {
                const h = Number(e.target.value);
                setState((s) => ({ ...s, hour: h }));
                goHour(h, true);
              }}
              className="min-w-0 flex-1"
            />
            <button
              onClick={() => goHour(live ? DUSK : null)}
              aria-pressed={live}
              className={`rounded-pane border px-3 py-2 text-[15px] whitespace-nowrap transition-colors ${live ? "border-gold text-gold-light" : "border-line hover:border-gold"}`}
            >
              {live ? "Live" : "Now"}
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div role="group" aria-label="How to move" className="grid flex-1 grid-cols-3 rounded-pane border border-line">
              {MODES.map(([id, label, Icon]) => (
                <button
                  key={id}
                  aria-pressed={move === id}
                  onClick={() => scene?.setMove(id)}
                  className={`flex items-center justify-center gap-2 py-2 text-[15px] transition-colors ${move === id ? "bg-gold text-night" : "text-ivory/85 hover:text-gold-light"}`}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
            <select
              aria-label="Picture detail"
              value={quality}
              onChange={(e) => {
                const q = e.target.value as typeof quality;
                setQuality(q);
                scene?.setQuality(q);
              }}
              className="h-10 rounded-pane border border-line bg-night px-2 text-[15px] max-sm:hidden"
            >
              <option value="high">Full detail</option>
              <option value="balanced">Balanced</option>
              <option value="fast">Fast</option>
            </select>
          </div>
          <p className="mt-3 hidden text-[15px] text-ash lg:block">
            {move === "orbit"
              ? "Drag to turn, scroll to zoom. Press W, A, S or D to fly."
              : move === "fly"
                ? "W A S D to fly, Q and E for height. Hold Shift to go faster."
                : "W A S D to walk, drag to look. The doors are open."}
          </p>
        </div>
      )}

      {roaming && <Keys held={held} walk={move === "walk"} press={(c, d) => scene?.press(c, d)} />}
      {state.atDoor && roaming && (
        <button onClick={() => onEnter(firstRoomOf("lobby"))} className={`${solid} pointer-events-auto absolute bottom-52 left-1/2 z-20 -translate-x-1/2 lg:bottom-44`}>
          <DoorOpen size={18} />
          Go in, or press F
        </button>
      )}
    </section>
  );
}

/** On-screen keys that light up with the keyboard and work by touch. */
function Keys({ held, walk, press }: { held: string[]; walk: boolean; press: (code: string, down: boolean) => void }) {
  const keys: [string, string, string][] = [
    ...(walk ? [] : ([["KeyQ", "Q", "Down"]] as [string, string, string][])),
    ["KeyW", "W", "Forward"],
    ...(walk ? [] : ([["KeyE", "E", "Up"]] as [string, string, string][])),
    ["KeyA", "A", "Left"],
    ["KeyS", "S", "Back"],
    ["KeyD", "D", "Right"],
  ];
  return (
    <div className="pointer-events-auto absolute bottom-6 left-1/2 z-20 grid -translate-x-1/2 gap-1.5" style={{ gridTemplateAreas: walk ? `". w ." "a s d"` : `"q w e" "a s d"` }}>
      {keys.map(([code, label, what]) => (
        <button
          key={code}
          aria-label={what}
          style={{ gridArea: label.toLowerCase(), touchAction: "none" }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            press(code, true);
          }}
          onPointerUp={() => press(code, false)}
          onPointerCancel={() => press(code, false)}
          onContextMenu={(e) => e.preventDefault()}
          className={`grid size-12 place-items-center rounded-pane border select-none ${held.includes(code) ? "border-gold bg-gold text-night" : "border-line bg-night/88 text-ivory"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
