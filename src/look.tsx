import { useMemo } from "react";
import type { Recipe } from "./types";
import { coverFor } from "./covers";

/** Each course gets its own color block, like a shelf of cookbook boxes. */
type Colors = { bg: string; oval: string; text: string };
const PALETTE: Record<string, Colors> = {
  Breakfast: { bg: "#F2C14E", oval: "#FBEBC0", text: "#2340B5" },
  Lunch: { bg: "#CFE4DC", oval: "#A6A23F", text: "#F7F3EA" },
  Dinner: { bg: "#E9572F", oval: "#F6C9B5", text: "#1A1918" },
  Appetizer: { bg: "#EFA6BE", oval: "#E9572F", text: "#FFF4EE" },
  Side: { bg: "#D9D3C3", oval: "#7F9A5B", text: "#F7F3EA" },
  Dessert: { bg: "#F6C3D2", oval: "#C2264E", text: "#FFF0F4" },
  Drink: { bg: "#BBDDEE", oval: "#2340B5", text: "#EAF2FF" },
  Other: { bg: "#E6E0D4", oval: "#1A1918", text: "#F5F1EA" },
};
const SET = Object.values(PALETTE);
/** Colors come from the category (Casseroles, Cookies, Pork...) so a shelf of mostly dinners still varies. */
export function colorsFor(r: { course: string; category?: string }): Colors {
  const key = (r.category || r.course || "").toLowerCase();
  if (!key) return PALETTE.Other;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SET[h % SET.length];
}

/** "N°07": a stable number for each recipe, oldest first, like pages in a book. */
export function useNumbers(recipes: Recipe[]): Map<string, string> {
  return useMemo(() => {
    const sorted = [...recipes].sort((a, b) => a.createdAt - b.createdAt || a.title.localeCompare(b.title));
    return new Map(sorted.map((r, i) => [r.id, "N°" + String(i + 1).padStart(2, "0")]));
  }, [recipes]);
}

/** The colored block that stands in for a photo (or frames one, when there is a photo). */
export function Tile({ r, num, big }: { r: Recipe; num?: string; big?: boolean }) {
  const c = colorsFor(r);
  const label = (r.category || r.course || "Recipe").toUpperCase();
  const img = coverFor(r);
  return (
    <div className={"tile" + (big ? " big" : "") + (img ? " photo" : "")} style={{ background: c.bg }}>
      {img && <img src={img} alt="" loading="lazy" decoding="async" onError={(e) => e.currentTarget.remove()} />}
      {num && <span className="no">{num}</span>}
      {!img && <span className="oval" style={{ background: c.oval, color: c.text }}>{label}</span>}
    </div>
  );
}

/** Thin line icons, drawn to match the tab bar. */
export const Icon = ({ name, size = 22 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="ico">{PATHS[name]}</svg>
);
const PATHS = {
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  pot: <><path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" /><path d="M2 10h2M20 10h2M9 6.5c0-1 1-1.5 1-2.5M14 6.5c0-1 1-1.5 1-2.5" /></>,
  serves: <><path d="M4 14a8 8 0 0 1 16 0z" /><path d="M2.5 17h19M12 4v2" /></>,
  knife: <><path d="M3 20 15.5 7.5a3 3 0 0 1 4.2 0l.3.3L7 21H3z" /><path d="m14 9 2 2" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  list: <><path d="M10 7h10M10 12h10M10 17h10" /><path d="m4 7 1.3 1.3L7.5 6M4 12l1.3 1.3 2.2-2.3M4 17l1.3 1.3 2.2-2.3" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>,
  share: <><path d="M12 15V3.5M8 7l4-4 4 4" /><path d="M6 11H5v9.5h14V11h-1" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
};
