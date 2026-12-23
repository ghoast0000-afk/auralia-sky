import { useId } from "react";
import { STAY_TYPES } from "../data/hotel";
import { go } from "../router";
import { addDays, todayIso } from "../system/dates";
import { freeRooms, setTrip, useHotel } from "../system/store";

/** The quick search along the bottom of the home page. */
export default function TripBar() {
  const id = useId();
  const { trip } = useHotel();
  const free = STAY_TYPES.reduce((n, t) => n + freeRooms(t, trip.arrive, trip.leave).length, 0);
  const cell = "flex flex-col gap-0.5 border-line px-5 py-3 lg:border-r";
  const input = "w-full bg-transparent text-[17px] text-ivory focus:outline-none";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go("/stay");
      }}
      className="pointer-events-auto grid grid-cols-2 rounded-pane border border-line bg-night/88 backdrop-blur-md focus-within:border-gold/60 lg:grid-cols-[1fr_1fr_0.8fr_auto]"
    >
      <div className={cell}>
        <label htmlFor={`${id}-a`} className="text-[14px] text-ash">
          Arrive
        </label>
        <input id={`${id}-a`} type="date" min={todayIso()} value={trip.arrive} onChange={(e) => e.target.value && setTrip({ arrive: e.target.value })} className={input} />
      </div>
      <div className={cell}>
        <label htmlFor={`${id}-l`} className="text-[14px] text-ash">
          Leave
        </label>
        <input
          id={`${id}-l`}
          type="date"
          min={addDays(trip.arrive, 1)}
          value={trip.leave}
          onChange={(e) => e.target.value && setTrip({ leave: e.target.value })}
          className={input}
        />
      </div>
      <div className={`${cell} lg:border-r-0`}>
        <label htmlFor={`${id}-g`} className="text-[14px] text-ash">
          Guests
        </label>
        <select id={`${id}-g`} value={trip.guests} onChange={(e) => setTrip({ guests: Number(e.target.value) })} className={`${input} [&>option]:bg-coal`}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="m-2 rounded-pane bg-gold px-6 py-3 font-medium text-night transition-colors hover:bg-gold-light max-lg:col-span-2">
        {free ? `See ${free} free rooms` : "See other dates"}
      </button>
    </form>
  );
}
