import { FLOORS, isStay, type Room } from "../data/hotel";

export interface Cell {
  className: string;
  label: string;
  disabled?: boolean;
}

const LEVELS = FLOORS.filter((f) => isStay(f.type)).reverse();

/**
 * The guest levels drawn as the tower's two faces, one square per room.
 * Used to pick a room, to show what is free, and to run the front desk.
 */
export default function Elevation({
  cell,
  onPick,
  onHover,
  numbers = false,
  floors = LEVELS,
}: {
  cell: (room: Room) => Cell;
  onPick: (room: Room) => void;
  onHover?: (room: Room | null) => void;
  numbers?: boolean;
  floors?: typeof LEVELS;
}) {
  const tile = (r: Room) => {
    const c = cell(r);
    return (
      <button
        key={r.id}
        type="button"
        disabled={c.disabled}
        aria-label={c.label}
        title={c.label}
        onClick={() => onPick(r)}
        onPointerEnter={() => onHover?.(r)}
        onPointerLeave={() => onHover?.(null)}
        onFocus={() => onHover?.(r)}
        onBlur={() => onHover?.(null)}
        className={`h-full min-w-0 flex-1 rounded-[1px] text-[13px] tabular-nums transition-colors duration-200 ${c.className}`}
      >
        {numbers && (
          <>
            <span className="max-sm:hidden">{r.number}</span>
            <span className="sm:hidden">{r.number.slice(-2)}</span>
          </>
        )}
      </button>
    );
  };
  return (
    <div>
      <div className="mb-2 grid grid-cols-[84px_1fr_1fr] gap-x-3 text-[14px] text-ash sm:grid-cols-[128px_1fr_1fr] sm:gap-x-5">
        <span />
        <span>River side</span>
        <span>City side</span>
      </div>
      <ul className={numbers ? "space-y-1" : "space-y-[3px]"}>
        {floors.map((f) => (
          <li key={f.index} className="grid grid-cols-[84px_1fr_1fr] items-center gap-x-3 sm:grid-cols-[128px_1fr_1fr] sm:gap-x-5">
            <span className="flex items-baseline gap-2 truncate text-[14px] sm:gap-3 sm:text-[15px]">
              <span className="w-5 shrink-0 text-right text-ash tabular-nums">{f.label}</span>
              <span className="truncate">{f.called}</span>
            </span>
            {f.rooms.length === 1 ? (
              <span className={`col-span-2 flex ${numbers ? "h-8" : "h-6"}`}>{tile(f.rooms[0])}</span>
            ) : (
              ["River", "City"].map((side) => (
                <span key={side} className={`flex gap-[3px] ${numbers ? "h-8" : "h-6"}`}>
                  {f.rooms.filter((r) => r.view === side).map(tile)}
                </span>
              ))
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
