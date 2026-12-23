import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useHotel } from "../system/store";

export const LINKS: [string, string][] = [
  ["The tower", "/tower"],
  ["Rooms", "/rooms"],
  ["Dining", "/dining"],
  ["Spa", "/spa"],
  ["Events", "/events"],
  ["My stay", "/my-stay"],
];

export default function Nav({ path, hidden }: { path: string; hidden: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { bookings } = useHotel();
  const current = bookings.some((b) => b.status === "booked" || b.status === "in");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setOpen(false), [path]);

  const filled = scrolled || open;
  return (
    <header
      inert={hidden}
      className={`fixed inset-x-0 top-0 z-30 border-b transition-opacity duration-300 ${filled ? "border-line bg-night" : "border-transparent"} ${hidden ? "opacity-0" : ""}`}
    >
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-night/85 to-transparent ${filled ? "hidden" : ""}`} />
      <div className="relative mx-auto flex h-[72px] max-w-[1400px] items-center justify-between gap-6 px-5 lg:px-10">
        <a href="#/" className="font-display text-[22px] whitespace-nowrap text-gold-light">
          Aurelia Sky Tower
        </a>
        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex xl:gap-9">
          {LINKS.map(([label, to]) => {
            const on = path.startsWith(to);
            return (
              <a
                key={to}
                href={`#${to}`}
                aria-current={on ? "page" : undefined}
                className={`relative text-[15px] underline-offset-[10px] transition-colors hover:text-gold-light ${on ? "text-gold-light underline" : "text-ivory/90"}`}
              >
                {label}
                {to === "/my-stay" && current && <span aria-label="You have a booking" className="absolute -top-0.5 -right-2.5 size-1.5 rounded-full bg-gold" />}
              </a>
            );
          })}
          <a href="#/stay" className="rounded-pane bg-gold px-5 py-2.5 text-[15px] font-medium text-night transition-colors hover:bg-gold-light">
            Book a room
          </a>
        </nav>
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className="-mr-2 grid size-11 place-items-center lg:hidden"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      {open && (
        <nav aria-label="Main" className="relative max-h-[calc(100svh-72px)] overflow-y-auto border-t border-line px-5 pb-6 lg:hidden">
          {[...LINKS, ["Book a room", "/stay"]].map(([label, to]) => (
            <a key={to} href={`#${to}`} className="block border-b border-line py-4 font-display text-2xl">
              {label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-[1400px] gap-8 px-5 py-14 lg:grid-cols-[1fr_auto] lg:px-10">
        <div>
          <a href="#/" className="font-display text-[22px] text-gold-light">
            Aurelia Sky Tower
          </a>
          <p className="mt-3 max-w-[44ch] text-[15px] leading-relaxed text-ash">
            A demonstration hotel. Bookings, guests and orders are kept in your browser.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-9 gap-y-3 text-ash lg:justify-end">
          {[...LINKS, ["Book a room", "/stay"], ["Front desk", "/desk"]].map(([label, to]) => (
            <a key={to} href={`#${to}`} className="transition-colors hover:text-gold-light">
              {label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
