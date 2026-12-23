import { isNumbered, type Floor, type Room } from "../data/hotel";

/** Clickable plan of one level, drawn to the same proportions as the tower. */
export default function FloorPlan({
  floor,
  chosen,
  taken,
  onHover,
  onPick,
}: {
  floor: Floor;
  chosen: Room | null;
  taken: (room: Room) => boolean;
  onHover: (room: Room | null) => void;
  onPick: (room: Room) => void;
}) {
  const { width: w, depth: d } = floor;
  const gap = w * 0.008;
  return (
    <svg viewBox={`-0.3 -0.3 ${w + 0.6} ${d + 0.6}`} className="block w-full" role="group" aria-label={`Plan of ${floor.called}`}>
      <rect width={w} height={d} className="fill-stone/60 stroke-line" strokeWidth={w * 0.005} />
      {floor.rooms.map((r) => {
        const [x0, z0, x1, z1] = r.rect;
        const on = chosen?.id === r.id;
        const full = taken(r);
        return (
          <g
            key={r.id}
            role="button"
            tabIndex={0}
            aria-label={`${r.called}${full ? ", taken on your dates" : ""}`}
            aria-pressed={on}
            className="group cursor-pointer outline-none"
            onPointerEnter={() => onHover(r)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onHover(r)}
            onBlur={() => onHover(null)}
            onClick={() => onPick(r)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onPick(r);
            }}
          >
            <rect
              x={x0 * w + gap}
              y={z0 * d + gap}
              width={(x1 - x0) * w - gap * 2}
              height={(z1 - z0) * d - gap * 2}
              className={`transition-colors group-focus-visible:stroke-ivory ${on ? "fill-gold" : full ? "fill-night/70 group-hover:fill-line" : "fill-gold/25 group-hover:fill-gold/55"}`}
              strokeWidth={w * 0.006}
            />
            {isNumbered(r) && (
              <text
                x={((x0 + x1) / 2) * w}
                y={((z0 + z1) / 2) * d}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={w * 0.05}
                className={`pointer-events-none ${on ? "fill-night" : full ? "fill-ash/60" : "fill-ivory"}`}
              >
                {r.number}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
