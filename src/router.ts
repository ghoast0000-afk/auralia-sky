import { useSyncExternalStore } from "react";

/** Pages live after the "#", so the site works from a single file. */
const read = () => window.location.hash.slice(1) || "/";
const subscribe = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};

export function useRoute() {
  const [path, query = ""] = useSyncExternalStore(subscribe, read).split("?");
  return { path: path.replace(/(.)\/$/, "$1"), query: new URLSearchParams(query) };
}

export function go(to: string, replace = false) {
  if (replace) window.location.replace(`#${to}`);
  else window.location.hash = to;
}
