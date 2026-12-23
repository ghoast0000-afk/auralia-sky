import { ArrowRight, Check } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import SlotBooker from "../components/SlotBooker";
import { Counter, DemoNote, Details, Facts, LookAround, PhotoHero, Picture, field, h2, lead, outline, solid, wrap } from "../components/ui";
import { ROOM_TYPES, STAY_TYPES, firstRoomOf, money, type Room, type RoomTypeId, type StayType } from "../data/hotel";
import { EVENTS } from "../data/services";
import { go } from "../router";
import { addDays, longDate, shortDate, todayIso } from "../system/dates";
import { enquire, freeRooms, setTrip, useHotel } from "../system/store";
import { RoomCard } from "./Home";

type Enter = (room: Room) => void;

const bookType = (type: StayType) => {
  setTrip({ type });
  go("/stay");
};

function RoomFacts({ id }: { id: StayType }) {
  const { trip } = useHotel();
  const t = ROOM_TYPES[id];
  const n = freeRooms(id, trip.arrive, trip.leave).length;
  return (
    <Facts
      className="mt-8"
      items={[
        ["From", `${money(t.rate!)} a night`],
        ["Size", t.size],
        ["Sleeps", t.capacity],
        ["Where", t.levels],
        [`${shortDate(trip.arrive)} to ${shortDate(trip.leave)}`, n ? `${n} free` : "Full"],
      ]}
    />
  );
}

export function Rooms({ onEnter }: { onEnter: Enter }) {
  return (
    <div className={`${wrap} pt-32 pb-24 lg:pt-44 lg:pb-32`}>
      <h1 className="font-display text-[44px] leading-[1.05] lg:text-[84px]">Rooms and suites</h1>
      <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-ash lg:text-lg">
        Three kinds of room, higher and larger as you go up. All 137 have their own name, and you choose which one is yours.
      </p>
      <div className="mt-16 space-y-16 lg:mt-24 lg:space-y-24">
        {STAY_TYPES.map((id) => {
          const t = ROOM_TYPES[id];
          return (
            <article key={id} className="grid gap-8 lg:grid-cols-[1.75fr_1fr] lg:gap-14">
              <a href={`#${t.href}`} className="group block" aria-label={t.name}>
                <Picture photo={t.photos[0]} className="h-[300px] lg:h-[580px]" />
              </a>
              <div className="flex flex-col">
                <h2 className="font-display text-[32px] leading-tight lg:text-[40px]">{t.name}</h2>
                <p className="mt-4 leading-relaxed text-ash">{t.description}</p>
                <RoomFacts id={id} />
                <div className="mt-8 flex flex-wrap gap-3 lg:mt-auto">
                  <a href={`#${t.href}`} className={solid}>
                    View room
                    <ArrowRight size={18} />
                  </a>
                  <button onClick={() => onEnter(firstRoomOf(id))} className={outline}>
                    360° view
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function RoomPage({ id, onEnter }: { id: StayType; onEnter: Enter }) {
  const t = ROOM_TYPES[id];
  return (
    <>
      <PhotoHero photo={t.photos[0]} title={t.name}>
        <div className="mt-8 flex flex-wrap gap-3">
          <LookAround onClick={() => onEnter(firstRoomOf(id))} />
          <button onClick={() => bookType(id)} className={outline}>
            Book from {money(t.rate!)}
          </button>
        </div>
      </PhotoHero>
      <section className={`${wrap} grid gap-14 py-20 lg:grid-cols-[1fr_1.25fr] lg:gap-24 lg:py-32`}>
        <div>
          <p className="font-display text-[26px] leading-snug lg:text-[32px]">{t.description}</p>
          <RoomFacts id={id} />
        </div>
        <Details items={t.features} />
      </section>
      <section className={`${wrap} grid gap-6 pb-24 lg:grid-cols-[1.35fr_1fr] lg:pb-32`}>
        <Picture photo={t.photos[1]} className="h-[300px] lg:h-[600px]" />
        <Picture photo={t.photos[2]} className="h-[300px] lg:h-[600px]" />
      </section>
      <section className="border-t border-line bg-coal">
        <div className={`${wrap} py-20 lg:py-28`}>
          <h2 className="font-display text-[32px] lg:text-[44px]">The other rooms</h2>
          <div className="mt-10 grid gap-x-6 gap-y-12 lg:grid-cols-2">
            {STAY_TYPES.filter((x) => x !== id).map((x) => (
              <RoomCard key={x} id={x} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function Place({ id, photos, onEnter }: { id: RoomTypeId; photos: number[]; onEnter: Enter }) {
  const t = ROOM_TYPES[id];
  return (
    <section className={`${wrap} py-20 lg:py-32`}>
      <div className="grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:gap-24">
        <div>
          <h2 className="font-display text-[36px] leading-[1.1] lg:text-[52px]">{t.name}</h2>
          <p className="mt-2 text-gold-light">
            {t.levels}, {t.capacity.toLowerCase()}
          </p>
          <p className={`${lead} mt-6 max-w-[46ch]`}>{t.description}</p>
          <LookAround onClick={() => onEnter(firstRoomOf(id))} className={`${solid} mt-9`} />
        </div>
        <Details items={t.features} />
      </div>
      <div className="mt-16 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {photos.map((p) => (
          <Picture key={p} photo={t.photos[p]} className="h-[300px] lg:h-[560px]" />
        ))}
      </div>
    </section>
  );
}

/** Scrolls to the booking form when a link asks for it. */
function useBookAnchor(wanted: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (wanted) window.setTimeout(() => ref.current?.scrollIntoView(), 80);
  }, [wanted]);
  return ref;
}

export function Dining({ onEnter, book }: { onEnter: Enter; book: boolean }) {
  const ref = useBookAnchor(book);
  return (
    <>
      <PhotoHero photo={ROOM_TYPES.restaurant.photos[0]} title="Dinner on one, drinks on the roof">
        <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ivory/90 lg:text-lg">
          Ember cooks from breakfast to late dinner. Afterglow opens onto the skyline, 23 levels above it.
        </p>
      </PhotoHero>
      <Place id="restaurant" photos={[1, 2]} onEnter={onEnter} />
      <div className="border-t border-line bg-coal">
        <Place id="skybar" photos={[0, 1]} onEnter={onEnter} />
      </div>
      <section ref={ref} className="scroll-mt-16 border-t border-line">
        <div className={`${wrap} py-20 lg:py-32`}>
          <h2 className={`${h2} mb-12`}>Book a table</h2>
          <SlotBooker places={["ember", "afterglow"]} />
        </div>
      </section>
    </>
  );
}

export function Spa({ onEnter, book }: { onEnter: Enter; book: boolean }) {
  const ref = useBookAnchor(book);
  return (
    <>
      <PhotoHero photo={ROOM_TYPES.spa.photos[0]} title="Swim level with the skyline">
        <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ivory/90 lg:text-lg">
          Level 2 belongs to hotel guests: a warm pool, heat, and somewhere quiet to lie down.
        </p>
      </PhotoHero>
      <Place id="spa" photos={[1, 2]} onEnter={onEnter} />
      <section ref={ref} className="scroll-mt-16 border-t border-line bg-coal">
        <div className={`${wrap} py-20 lg:py-32`}>
          <h2 className={`${h2} mb-12`}>Book a treatment</h2>
          <SlotBooker places={["stillwater"]} />
        </div>
      </section>
    </>
  );
}

export function Events({ wanted }: { wanted: string | null }) {
  const id = useId();
  const form = useRef<HTMLElement>(null);
  const [place, setPlace] = useState(() => EVENTS.find((e) => e.id === wanted)?.id ?? EVENTS[0].id);
  const [guests, setGuests] = useState(12);
  const [date, setDate] = useState(() => addDays(todayIso(), 21));
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const event = EVENTS.find((e) => e.id === place)!;
  const max = Number(event.seats.match(/\d+/)![0]);

  const choose = (e: string) => {
    setPlace(e);
    setSent(false);
    form.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <PhotoHero photo={ROOM_TYPES.penthouse.photos[2]} title="An evening of your own">
        <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ivory/90 lg:text-lg">
          Dinner for eight, a launch for sixty, or the whole roof at sunset.
        </p>
      </PhotoHero>
      <section className={`${wrap} space-y-16 py-20 lg:space-y-24 lg:py-32`}>
        {EVENTS.map((e, i) => (
          <article key={e.id} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-20">
            <Picture photo={ROOM_TYPES[e.photo[0] as RoomTypeId].photos[e.photo[1]]} className={`h-[300px] lg:h-[460px] ${i % 2 ? "lg:order-2" : ""}`} />
            <div>
              <h2 className="font-display text-[34px] leading-tight lg:text-[48px]">{e.name}</h2>
              <p className="mt-2 text-gold-light">
                {e.where}. {e.seats}
              </p>
              <p className={`${lead} mt-5 max-w-[44ch]`}>{e.note}</p>
              <button onClick={() => choose(e.id)} className={`${outline} mt-8`}>
                Ask about this
              </button>
            </div>
          </article>
        ))}
      </section>
      <section ref={form} className="scroll-mt-16 border-t border-line bg-coal">
        <div className={`${wrap} grid gap-12 py-20 lg:grid-cols-[1fr_1.2fr] lg:gap-20 lg:py-28`}>
          <div>
            <h2 className={`${h2} max-w-[11ch]`}>Tell us what you have in mind</h2>
            <div className="mt-6 max-w-[42ch]">
              <DemoNote>This is a demonstration hotel. Your enquiry goes to the Front desk page in this browser, and nowhere else.</DemoNote>
            </div>
          </div>
          {sent ? (
            <div className="self-center">
              <Check size={32} className="text-leaf" />
              <p className="mt-4 font-display text-[30px]">Your enquiry is with the front desk</p>
              <p className="mt-2 text-ash">
                {event.name}, {longDate(date)}, {Math.min(guests, max)} guests.
              </p>
              <button onClick={() => setSent(false)} className={`${outline} mt-7`}>
                Send another
              </button>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                setTried(true);
                if (name.trim().length < 2) return;
                enquire(name.trim(), `Event: ${event.name}`, `${longDate(date)}, ${Math.min(guests, max)} guests. ${note}`.trim());
                setSent(true);
                setTried(false);
                setNote("");
              }}
              className="grid gap-5 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-p`}>Place</label>
                <select id={`${id}-p`} value={place} onChange={(e) => setPlace(e.target.value)} className={`${field} mt-2`}>
                  {EVENTS.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}, {e.seats.toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${id}-d`}>Date</label>
                <input id={`${id}-d`} type="date" min={todayIso()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${field} mt-2`} />
              </div>
              <div>
                <span>Guests</span>
                <div className="mt-2">
                  <Counter what="Guests" value={Math.min(guests, max)} min={2} max={max} onChange={setGuests} />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-n`}>Your name</label>
                <input id={`${id}-n`} value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} className={`${field} mt-2`} />
                {tried && name.trim().length < 2 && <p className="mt-2 text-clay">Tell us who is asking.</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-t`}>Anything we should know</label>
                <textarea id={`${id}-t`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-2 h-auto py-3`} />
              </div>
              <button type="submit" className={`${solid} justify-self-start`}>
                Send the enquiry
              </button>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
