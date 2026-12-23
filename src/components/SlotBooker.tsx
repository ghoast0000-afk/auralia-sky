import { useId, useMemo, useState } from "react";
import { money } from "../data/hotel";
import { BOOKABLE, type Bookable } from "../data/services";
import { longDate, todayIso } from "../system/dates";
import { openTimes, release, reserve, useHotel } from "../system/store";
import { Counter, DemoNote, field, h3, solid } from "./ui";

/** Books a table or a treatment from the times that are really left. */
export default function SlotBooker({ places }: { places: Bookable["id"][] }) {
  const id = useId();
  const hotel = useHotel();
  const today = todayIso();
  const stay = hotel.bookings.find((b) => b.status === "in" || b.status === "booked");
  const [place, setPlace] = useState(places[0]);
  const [date, setDate] = useState(today);
  const [guests, setGuests] = useState(2);
  const [time, setTime] = useState<string | null>(null);
  const [option, setOption] = useState(0);
  const [name, setName] = useState(stay ? `${stay.first} ${stay.last}` : "");
  const [tried, setTried] = useState(false);
  const spot = BOOKABLE[place];
  const times = useMemo(() => openTimes(hotel, place, date), [hotel, place, date]);
  const mine = hotel.slots.filter((s) => places.includes(s.place) && s.date >= today);
  const chosen = times.find((t) => t.time === time && t.left > 0);
  const extra = spot.options?.[option];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!chosen || name.trim().length < 2) return;
    reserve(
      { place, date, time: chosen.time, guests: spot.options ? 1 : guests, name: name.trim(), option: extra?.name, ref: stay?.ref },
      extra?.price,
    );
    setTime(null);
    setTried(false);
  };

  return (
    <div className="grid gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
      <form onSubmit={submit} noValidate>
        {places.length > 1 && (
          <div role="group" aria-label="Where" className="mb-7 flex flex-wrap gap-3">
            {places.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={p === place}
                onClick={() => {
                  setPlace(p);
                  setTime(null);
                }}
                className={`rounded-pane border px-5 py-3 transition-colors ${p === place ? "border-gold text-gold-light" : "border-line text-ash hover:text-ivory"}`}
              >
                {BOOKABLE[p].title}
              </button>
            ))}
          </div>
        )}

        {spot.options && (
          <fieldset className="mb-7">
            <legend className="mb-2">Treatment</legend>
            <div className="border-t border-line">
              {spot.options.map((o, i) => (
                <label key={o.id} className="flex cursor-pointer items-center gap-4 border-b border-line py-3.5 has-checked:text-gold-light">
                  <input type="radio" name={`${id}-o`} checked={i === option} onChange={() => setOption(i)} className="size-4 accent-[#cba65e]" />
                  <span className="flex-1">{o.name}</span>
                  <span className="tabular-nums">{money(o.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-d`}>Date</label>
            <input
              id={`${id}-d`}
              type="date"
              min={today}
              value={date}
              onChange={(e) => {
                if (!e.target.value) return;
                setDate(e.target.value);
                setTime(null);
              }}
              className={`${field} mt-2`}
            />
          </div>
          {!spot.options && (
            <div>
              <span>Guests</span>
              <div className="mt-2">
                <Counter what="Guests" value={guests} min={1} max={8} onChange={setGuests} />
              </div>
            </div>
          )}
        </div>

        <p className="mt-7">Time</p>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5" role="group" aria-label="Time">
          {times.map((t) => (
            <button
              key={t.time}
              type="button"
              disabled={!t.left}
              aria-pressed={t.time === time}
              onClick={() => setTime(t.time)}
              className={`rounded-pane border py-2.5 text-center tabular-nums transition-colors ${
                t.time === time && t.left ? "border-gold bg-gold text-night" : t.left ? "border-line hover:border-gold" : "border-line/50 text-ash/40"
              }`}
            >
              <span className="block">{t.time}</span>
              <span className={`block text-[13px] ${t.time === time && t.left ? "" : "text-ash"} ${t.left ? "" : "opacity-50"}`}>
                {t.left ? (t.left <= 2 ? `${t.left} left` : "Free") : "Full"}
              </span>
            </button>
          ))}
        </div>
        {tried && !chosen && <p className="mt-2 text-clay">Choose a time that is still free.</p>}

        <div className="mt-7">
          <label htmlFor={`${id}-n`}>Name</label>
          <input id={`${id}-n`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={`${field} mt-2`} />
          {tried && name.trim().length < 2 && <p className="mt-2 text-clay">Tell us who to expect.</p>}
        </div>
        <button type="submit" className={`${solid} mt-7`}>
          {spot.options ? "Book the treatment" : "Book the table"}
        </button>
      </form>

      <aside>
        <h3 className={h3}>{mine.length ? "Booked by you" : "Nothing booked yet"}</h3>
        {mine.length > 0 && (
          <ul className="mt-5 border-t border-line">
            {mine.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-4 border-b border-line py-4">
                <div>
                  <p className="text-gold-light">
                    {BOOKABLE[s.place].title}, {s.time}
                  </p>
                  <p className="mt-1 text-ash">
                    {longDate(s.date)}, {s.option ?? `for ${s.guests}`}
                  </p>
                </div>
                <button onClick={() => release(s.id)} className="shrink-0 text-ash underline underline-offset-4 hover:text-ivory">
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5">
          <DemoNote>
            {stay
              ? "It is linked to your room, so it also appears on the My stay page."
              : "Book a room as well and it all appears together on the My stay page."}
          </DemoNote>
        </div>
      </aside>
    </div>
  );
}
