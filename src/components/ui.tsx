import { ArrowRight, Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { Photo } from "../data/hotel";

const button =
  "inline-flex items-center justify-center gap-2.5 rounded-pane px-6 py-3.5 font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const solid = `${button} bg-gold text-night enabled:hover:bg-gold-light [a&]:hover:bg-gold-light`;
export const outline = `${button} border border-gold/70 text-ivory hover:border-gold-light hover:bg-gold/12`;
export const small =
  "inline-flex items-center justify-center gap-2 rounded-pane border border-line px-4 py-2.5 text-[15px] whitespace-nowrap transition-colors enabled:hover:border-gold enabled:hover:text-gold-light disabled:opacity-45";
export const wrap = "mx-auto w-full max-w-[1400px] px-5 lg:px-10";
export const h2 = "font-display text-[40px] leading-[1.08] text-balance lg:text-[64px]";
export const h3 = "font-display text-[28px] leading-tight lg:text-[34px]";
export const lead = "text-[17px] leading-relaxed text-ash";
export const field =
  "h-12 w-full rounded-pane border border-line bg-night px-4 text-ivory transition-colors placeholder:text-ash/60 hover:border-ash/50 focus:border-gold focus:outline-none";

export function Picture({ photo, className = "", eager = false }: { photo: Photo; className?: string; eager?: boolean }) {
  return (
    <span className={`block overflow-hidden bg-coal ${className}`}>
      <img
        src={photo.src}
        alt={photo.alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.03]"
      />
    </span>
  );
}

export function PhotoHero({ photo, title, children }: { photo: Photo; title: string; children?: ReactNode }) {
  return (
    <section className="relative flex min-h-[560px] items-end lg:h-[86svh]">
      <Picture photo={photo} eager className="absolute inset-0" />
      <div className="absolute inset-0 bg-linear-to-t from-night via-night/35 via-45% to-night/45" />
      <div className={`${wrap} relative pt-40 pb-12 lg:pb-16`}>
        <h1 className="max-w-[16ch] font-display text-[44px] leading-[1.05] text-balance lg:text-[84px]">{title}</h1>
        {children}
      </div>
    </section>
  );
}

/** Term and description rows, used for features and facts. */
export function Details({ items }: { items: [string, string][] }) {
  return (
    <dl className="border-t border-line">
      {items.map(([k, v]) => (
        <div key={k} className="grid gap-x-8 gap-y-1 border-b border-line py-6 sm:grid-cols-[180px_1fr]">
          <dt className="font-display text-xl text-gold-light">{k}</dt>
          <dd className="leading-relaxed text-ash">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Facts({ items, className = "" }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={`border-t border-line ${className}`}>
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-6 border-b border-line py-3.5">
          <dt className="text-ash">{k}</dt>
          <dd className="text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LookAround({ onClick, label = "Look around in 360°", className = solid }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button onClick={onClick} className={className}>
      {label}
      <ArrowRight size={18} />
    </button>
  );
}

export function Counter({
  value,
  min,
  max,
  onChange,
  what,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  what: string;
}) {
  const step = "grid size-10 place-items-center rounded-pane transition-colors enabled:hover:text-gold-light disabled:opacity-30";
  return (
    <div role="group" aria-label={what} className={`${field} flex items-center justify-between px-1`}>
      <button type="button" aria-label={`Fewer ${what.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)} className={step}>
        <Minus size={18} />
      </button>
      <span aria-live="polite" className="tabular-nums">
        {value}
      </span>
      <button type="button" aria-label={`More ${what.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)} className={step}>
        <Plus size={18} />
      </button>
    </div>
  );
}

/** Shown wherever a visitor might think a real hotel will act on what they entered. */
export function DemoNote({ children }: { children?: ReactNode }) {
  return (
    <p className="text-[15px] leading-relaxed text-ash">
      {children ?? "This is a demonstration hotel. What you enter stays in this browser, and nothing is charged or sent."}
    </p>
  );
}
