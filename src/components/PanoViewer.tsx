import { ArrowLeft, Info, Maximize, Minus, Pause, Play, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ROOM_TYPES, TYPE_ORDER, firstRoomOf, isStay, money, whereIs, type Room, type StayType } from "../data/hotel";
import { go } from "../router";
import { plural, shortDate } from "../system/dates";
import { isFree, nightlyRates, setTrip, useHotel } from "../system/store";
import { PanoramaViewer } from "../three/PanoramaViewer";
import { solid } from "./ui";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function PanoViewer({
  room,
  backLabel,
  onClose,
  onNavigate,
}: {
  room: Room;
  backLabel: string;
  onClose: () => void;
  onNavigate: (room: Room) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const viewer = useRef<PanoramaViewer | null>(null);
  const marks = useRef<(HTMLButtonElement | null)[]>([]);
  const { trip } = useHotel();
  const [loading, setLoading] = useState(true);
  const [turning, setTurning] = useState(() => !still());
  const [info, setInfo] = useState(() => window.innerWidth >= 1024);
  const [active, setActive] = useState<number | null>(null);
  const type = ROOM_TYPES[room.type];
  const stay = isStay(room.type);
  const free = stay && isFree(room.id, trip.arrive, trip.leave);
  const rates = stay ? nightlyRates(room, trip.arrive, trip.leave) : [];

  useEffect(() => {
    const v = new PanoramaViewer(mount.current!);
    v.onLoaded = () => setLoading(false);
    if (still()) v.setAutoRotate(false);
    viewer.current = v;
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => {
      v.dispose();
      viewer.current = null;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    setActive(null);
    viewer.current?.load(type.pano, type.arrive ?? type.facing);
    viewer.current?.setMarkers(type.spots.flatMap((s, i) => (marks.current[i] ? [{ u: s.u, v: s.v, el: marks.current[i]! }] : [])));
  }, [type]);

  useEffect(() => {
    const turns = (code: string) => /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(code);
    const down = (e: KeyboardEvent) => {
      if (turns(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setTurning(false);
        viewer.current?.press(e.code, true);
      }
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") viewer.current?.zoom(-8);
      if (e.key === "-") viewer.current?.zoom(8);
    };
    const up = (e: KeyboardEvent) => viewer.current?.press(e.code, false);
    const release = () => viewer.current?.releaseKeys();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [onClose]);

  const visit = useCallback(
    (i: number) => {
      setActive(i);
      setTurning(false);
      viewer.current?.setAutoRotate(false);
      viewer.current?.lookAt(type.spots[i].u, type.spots[i].v);
    },
    [type],
  );

  const pill = "rounded-pane bg-night/85 backdrop-blur-md";
  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`${room.called} in 360 degrees`}
      tabIndex={-1}
      className={`fixed inset-0 z-50 bg-night outline-none transition-opacity duration-700 ${loading ? "opacity-0" : "opacity-100"}`}
    >
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-linear-to-t from-night/85 to-transparent" />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {type.spots.map((s, i) => (
          <button
            key={s.label}
            ref={(el) => {
              marks.current[i] = el;
            }}
            onClick={() => visit(i)}
            aria-label={s.label}
            style={{ opacity: 0 }}
            className="group absolute top-0 left-0 grid size-11 place-items-center"
          >
            <span className="absolute size-6 rounded-full border border-gold-light" style={{ animation: "ping-soft 3s ease-out infinite" }} />
            <span className="size-3 rounded-full border-2 border-night bg-gold-light" />
            <span className="absolute left-9 rounded-pane bg-night/90 px-3 py-1.5 whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              {s.label}
            </span>
          </button>
        ))}
      </div>

      <button onClick={onClose} className={`${pill} absolute top-4 left-4 flex items-center gap-2 px-4 py-3 transition-colors hover:text-gold-light lg:top-6 lg:left-6`}>
        <ArrowLeft size={18} />
        {backLabel}
      </button>

      {info ? (
        <section className={`${pill} absolute top-20 right-4 left-4 max-h-[52vh] overflow-y-auto p-6 lg:top-6 lg:right-6 lg:left-auto lg:max-h-[calc(100vh-13rem)] lg:w-[370px]`}>
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-display text-[32px] leading-tight text-gold-light">{room.called}</h2>
            <button onClick={() => setInfo(false)} aria-label="Hide details" className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center text-ash hover:text-ivory">
              <X size={20} />
            </button>
          </div>
          <p className="mt-1 text-ash">{whereIs(room)}</p>
          <p className="mt-4 leading-relaxed text-ivory/90">{type.description}</p>
          <ul className="mt-5 border-t border-line">
            {type.spots.map((s, i) => (
              <li key={s.label} className="border-b border-line">
                <button onClick={() => visit(i)} aria-expanded={active === i} className={`w-full py-2.5 text-left transition-colors ${active === i ? "text-gold-light" : "hover:text-gold-light"}`}>
                  {s.label}
                  {active === i && <span className="mt-1 block text-[15px] leading-relaxed text-ash">{s.note}</span>}
                </button>
              </li>
            ))}
          </ul>
          {stay && (
            <>
              <p className="mt-5 leading-relaxed">
                {free
                  ? `${money(rates.reduce((a, b) => a + b, 0))} for ${plural(rates.length, "night")}, ${shortDate(trip.arrive)} to ${shortDate(trip.leave)}`
                  : `Taken between ${shortDate(trip.arrive)} and ${shortDate(trip.leave)}`}
              </p>
              <button
                onClick={() => {
                  setTrip({ type: room.type as StayType, roomId: free ? room.id : null });
                  go("/stay", true);
                }}
                className={`${solid} mt-4 w-full`}
              >
                {free ? "Book this room" : "See what is free"}
              </button>
            </>
          )}
        </section>
      ) : (
        <button onClick={() => setInfo(true)} className={`${pill} absolute top-4 right-4 flex items-center gap-2 px-4 py-3 transition-colors hover:text-gold-light lg:top-6 lg:right-6`}>
          <Info size={18} />
          Details
        </button>
      )}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between lg:p-6">
        <nav aria-label="Other places" className="flex gap-2 overflow-x-auto p-1">
          {TYPE_ORDER.map((t) => {
            const on = t === room.type;
            return (
              <button key={t} onClick={() => !on && onNavigate(firstRoomOf(t))} aria-current={on} className="group w-32 shrink-0 text-left">
                <span className={`block h-[68px] overflow-hidden rounded-pane border ${on ? "border-gold" : "border-transparent"}`}>
                  <img src={ROOM_TYPES[t].photos[0].src} alt="" className="h-full w-full object-cover transition-opacity group-hover:opacity-80" />
                </span>
                <span className={`mt-1.5 block truncate text-[14px] ${on ? "text-gold-light" : ""}`}>{ROOM_TYPES[t].name}</span>
              </button>
            );
          })}
        </nav>
        <div className={`${pill} flex shrink-0 self-start lg:self-auto`}>
          <Tool label="Zoom out" onClick={() => viewer.current?.zoom(9)}>
            <Minus size={18} />
          </Tool>
          <Tool label="Zoom in" onClick={() => viewer.current?.zoom(-9)}>
            <Plus size={18} />
          </Tool>
          <Tool
            label={turning ? "Stop turning" : "Turn slowly"}
            onClick={() => {
              viewer.current?.setAutoRotate(!turning);
              setTurning(!turning);
            }}
          >
            {turning ? <Pause size={18} /> : <Play size={18} />}
          </Tool>
          <Tool
            label="Full screen"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen?.();
              else void dialog.current?.requestFullscreen?.();
            }}
          >
            <Maximize size={18} />
          </Tool>
        </div>
      </div>
    </div>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} className="grid size-11 place-items-center transition-colors hover:text-gold-light">
      {children}
    </button>
  );
}
