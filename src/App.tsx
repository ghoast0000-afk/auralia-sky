import { useCallback, useEffect, useRef, useState } from "react";
import Nav, { Footer } from "./components/Nav";
import PanoViewer from "./components/PanoViewer";
import { FLOORS, ROOM_TYPES, isStay, roomById, whereIs, type Room } from "./data/hotel";
import Desk from "./pages/Desk";
import Home from "./pages/Home";
import MyStay from "./pages/MyStay";
import { Dining, Events, RoomPage, Rooms, Spa } from "./pages/Places";
import Stay from "./pages/Stay";
import Tower, { type TowerBus } from "./pages/Tower";
import { go, useRoute } from "./router";
import { isFree, occupant, useHotel } from "./system/store";
import { TowerScene } from "./three/TowerScene";

const TITLES: Record<string, string> = {
  "/tower": "The tower",
  "/rooms": "Rooms and suites",
  "/dining": "Dining",
  "/spa": "Spa",
  "/events": "Events",
  "/stay": "Book your room",
  "/my-stay": "My stay",
  "/desk": "Front desk",
};

export default function App() {
  const { path, query } = useRoute();
  const hotel = useHotel();
  const kind = path.startsWith("/rooms/") ? path.slice(7) : null;
  const onTower = path === "/tower";
  const home = !onTower && !(path in TITLES) && !isStay(kind);
  const withScene = onTower || home;
  const inside = roomById(query.get("inside"));

  const stage = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const scene = useRef<TowerScene | null>(null);
  const bus = useRef<TowerBus>({});
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [wanted, setWanted] = useState(withScene);
  const [visible, setVisible] = useState(true);
  const [floor, setFloor] = useState<number | null>(null);
  const [hover, setHover] = useState<{ room: Room; x: number; y: number } | null>(null);
  const [flying, setFlying] = useState(false);
  /** Whether "back" should undo the step that opened the room. */
  const pushed = useRef(false);
  const flewTo = useRef<Room | null>(null);

  const insideUrl = (r: Room) => {
    const q = new URLSearchParams(query);
    q.set("inside", r.id);
    return `${path}?${q}`;
  };
  const open = (r: Room) => {
    pushed.current = true;
    go(insideUrl(r));
  };
  const flyIn = (r: Room) => {
    if (!scene.current || status !== "ready") return open(r);
    setHover(null);
    setFlying(true);
    const from = window.location.hash;
    scene.current.flyToRoom(r, () => {
      setFlying(false);
      if (window.location.hash !== from) return;
      flewTo.current = r;
      open(r);
    });
  };
  const flyRef = useRef(flyIn);
  flyRef.current = flyIn;

  const close = useCallback(() => {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
      return;
    }
    const q = new URLSearchParams(window.location.hash.split("?")[1]);
    q.delete("inside");
    go(path + (q.size ? `?${q}` : ""), true);
  }, [path]);

  // ---------------------------------------------------------------- the tower
  useEffect(() => {
    if (withScene) setWanted(true);
  }, [withScene]);

  useEffect(() => {
    if (!wanted) return;
    try {
      const s = new TowerScene(mount.current!, {
        onHover: (room, x, y) => setHover(room ? { room, x, y } : null),
        onSelect: (room) => flyRef.current(room),
        onReady: () => setStatus("ready"),
        onTick: (t) => bus.current.tick?.(t),
        onMove: (m) => bus.current.move?.(m),
        onKeys: (k) => bus.current.keys?.(k),
      });
      scene.current = s;
      return () => {
        s.dispose();
        scene.current = null;
      };
    } catch {
      setStatus("failed");
    }
  }, [wanted]);

  // the windows show who is really in, and which rooms are free
  useEffect(() => {
    scene.current?.setRooms((r) => {
      if (!isStay(r.type)) return { here: "in", free: false };
      const b = occupant(hotel, r.id);
      const own = b && !b.sample && b.status === "in";
      return {
        here: own ? (b.controls?.lights === false ? "off" : "on") : b?.status === "in" ? "in" : "empty",
        free: isFree(r.id, hotel.trip.arrive, hotel.trip.leave),
      };
    });
  }, [hotel, wanted]);

  useEffect(() => {
    if (withScene) scene.current?.setMode(onTower ? "explore" : "hero");
  }, [withScene, onTower, wanted]);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(stage.current!);
    return () => io.disconnect();
  }, []);

  const drawing = withScene && visible && !inside;
  useEffect(() => scene.current?.setActive(drawing), [drawing, wanted]);

  useEffect(() => {
    if (inside || !flewTo.current) return;
    const r = flewTo.current;
    flewTo.current = null;
    // on foot you return to where you stood; otherwise to the level you visited
    if (withScene && scene.current?.leaveRoom(r) && onTower) setFloor(r.floor);
  }, [inside, withScene, onTower]);

  // ---------------------------------------------------------------- page
  useEffect(() => {
    window.scrollTo(0, 0);
    setHover(null);
    setFloor(null);
    const name = isStay(kind) ? ROOM_TYPES[kind].name : TITLES[path];
    document.title = name ? `${name} | Aurelia Sky Tower` : "Aurelia Sky Tower | See your room before you book";
  }, [path, kind]);

  useEffect(() => {
    document.documentElement.style.overflow = inside || onTower ? "hidden" : "";
  }, [inside, onTower]);

  const page = () => {
    if (onTower)
      return (
        <Tower
          scene={scene.current}
          ready={status === "ready"}
          failed={status === "failed"}
          bus={bus}
          floor={floor}
          onFloor={setFloor}
          query={query}
          onEnter={flyIn}
        />
      );
    if (isStay(kind)) return <RoomPage id={kind} onEnter={open} />;
    switch (path) {
      case "/rooms":
        return <Rooms onEnter={open} />;
      case "/dining":
        return <Dining onEnter={open} book={query.has("book")} />;
      case "/spa":
        return <Spa onEnter={open} book={query.has("book")} />;
      case "/events":
        return <Events key={query.get("for")} wanted={query.get("for")} />;
      case "/stay":
        return <Stay wanted={query.get("room")} onEnter={open} />;
      case "/my-stay":
        return <MyStay wanted={query.get("ref")} onEnter={open} />;
      case "/desk":
        return <Desk tab={query.get("tab")} />;
      default:
        return <Home failed={status === "failed"} onEnter={open} />;
    }
  };

  return (
    <>
      <Nav path={path} hidden={flying} />
      <div ref={stage} className={`absolute inset-x-0 top-0 h-svh min-h-[660px] overflow-hidden bg-night ${withScene ? "" : "hidden"}`}>
        <div ref={mount} className={`absolute inset-0 transition-opacity duration-1000 ${status === "ready" ? "opacity-100" : "opacity-0"}`} />
        {hover && !flying && (
          <div
            className="pointer-events-none absolute z-10 rounded-pane border border-gold/60 bg-night/92 px-4 py-2.5 whitespace-nowrap"
            style={{ left: hover.x, top: hover.y, transform: `translate(${hover.x > window.innerWidth - 300 ? "calc(-100% - 16px)" : "16px"}, -50%)` }}
          >
            <p className="font-display text-xl text-gold-light">{hover.room.called}</p>
            <p className="text-[15px] text-ash">
              {ROOM_TYPES[hover.room.type].name === hover.room.called ? FLOORS[hover.room.floor].title : `${ROOM_TYPES[hover.room.type].name}. ${whereIs(hover.room)}`}
            </p>
          </div>
        )}
      </div>
      <main
        key={path}
        inert={flying}
        className={`relative transition-opacity duration-500 ${withScene ? "pointer-events-none" : "min-h-svh"} ${flying ? "opacity-0" : ""}`}
      >
        {page()}
      </main>
      {!onTower && (
        <div className="relative bg-night">
          <Footer />
        </div>
      )}
      {inside && (
        <PanoViewer
          room={inside}
          backLabel={withScene ? "Back outside" : "Back"}
          onClose={close}
          onNavigate={(r) => {
            flewTo.current = null;
            go(insideUrl(r), true);
          }}
        />
      )}
    </>
  );
}
