import type { ListItem } from "./types";

/* ---------- quantities ---------- */

const UNI: Record<string, string> = { "½": " 1/2", "¼": " 1/4", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3", "⅛": " 1/8" };
const clean = (s: string) => s.replace(/[½¼¾⅓⅔⅛]/g, (c) => UNI[c]).replace(/\s+/g, " ").trim();

function parseNum(s: string): number | null {
  const m = s.trim().match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$|^(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  if (m[4] !== undefined) return parseFloat(m[4]);
  return (m[1] ? parseInt(m[1], 10) : 0) + parseInt(m[2], 10) / parseInt(m[3], 10);
}

const FRACS: [number, string][] = [[0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"], [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"], [1, ""]];

/** 1.5 -> "1 1/2". Returns null if it is not close to a friendly fraction. */
function niceFrac(n: number, tol = 0.03, only?: string[]): string | null {
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  for (const [v, s] of FRACS) {
    if (only && s && !only.includes(s)) continue;
    if (Math.abs(rest - v) <= tol) {
      const w = v === 1 ? whole + 1 : whole;
      return [w || (s ? "" : "0"), s].filter((x) => x !== "").join(" ") || "0";
    }
  }
  return null;
}
export function fmtQty(n: number): string {
  return niceFrac(n) ?? String(Math.round(n * 10) / 10);
}

/* ---------- units ---------- */

const UNIT_ALIAS: Record<string, string> = {
  c: "cup", cup: "cup", cups: "cup",
  tsp: "tsp", tsps: "tsp", teaspoon: "tsp", teaspoons: "tsp",
  tbsp: "tbsp", tbsps: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp", t: "tsp",
  lb: "lb", lbs: "lb", pound: "lb", pounds: "lb",
  oz: "oz", ounce: "oz", ounces: "oz",
  clove: "clove", cloves: "clove", slice: "slice", slices: "slice", strip: "strip", strips: "strip",
  can: "can", cans: "can", jar: "jar", jars: "jar", box: "box", boxes: "box", bag: "bag", bags: "bag",
  pkg: "pkg", pkgs: "pkg", package: "pkg", packages: "pkg", stick: "stick", sticks: "stick",
  loaf: "loaf", loaves: "loaf", bunch: "bunch", bunches: "bunch", head: "head", heads: "head",
  pinch: "pinch", dash: "dash", large: "large", small: "small", medium: "medium",
};
const VOL: Record<string, number> = { tsp: 1, tbsp: 3, cup: 48 };
const WT: Record<string, number> = { oz: 1, lb: 16 };
const PLURAL: Record<string, string> = { clove: "cloves", slice: "slices", strip: "strips", can: "cans", jar: "jars", box: "boxes", bag: "bags", stick: "sticks", loaf: "loaves", bunch: "bunches", head: "heads" };
const CUP_FRACS = ["1/4", "1/3", "1/2", "2/3", "3/4"];
const SHOW: Record<string, string> = { cup: "c", tsp: "tsp", tbsp: "Tbsp", lb: "lb", oz: "oz" };

export interface Amount {
  qty: number | null; // null means "can't do math on this"
  unit: string;       // normalized unit key ("" for plain counts)
  rawUnit: string;    // as written, for display when scaling
  raw: string;
}

export function parseAmount(amount: string): Amount {
  const raw = clean(amount || "");
  if (!raw) return { qty: null, unit: "", rawUnit: "", raw: "" };
  if (/[+]|\beach\b|\bto taste\b|\bunclear\b/i.test(raw)) return { qty: null, unit: "", rawUnit: "", raw };
  // "15 oz can": the number is a size, treat as one container
  const multi = raw.match(/^(\d+)\s*[×x]\s*(\d+(?:\.\d+)?)\s*(oz|lb)s?\s+(can|jar|box|bag|pkg|package|bottle|carton)s?$/i);
  if (multi) return { qty: parseInt(multi[1], 10), unit: `${multi[2]} ${UNIT_ALIAS[multi[3].toLowerCase()]} ${UNIT_ALIAS[multi[4].toLowerCase()] || multi[4].toLowerCase()}`, rawUnit: "", raw };
  const pack = raw.match(/^(\d+(?:\.\d+)?)\s*(oz|lb|ounce|pound)s?\s+(can|jar|box|bag|pkg|package|bottle|carton)s?$/i);
  if (pack) return { qty: 1, unit: `${pack[1]} ${UNIT_ALIAS[pack[2].toLowerCase()] || pack[2].toLowerCase()} ${UNIT_ALIAS[pack[3].toLowerCase()] || pack[3].toLowerCase()}`, rawUnit: raw.replace(/^[\d.]+\s*/, ""), raw };
  const m = raw.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s+(.+))?$/);
  if (!m) return { qty: null, unit: "", rawUnit: "", raw };
  const qty = parseNum(m[1]);
  if (qty === null) return { qty: null, unit: "", rawUnit: "", raw };
  const rest = (m[2] || "").trim();
  if (!rest) return { qty, unit: "", rawUnit: "", raw };
  const u = UNIT_ALIAS[rest.toLowerCase().replace(/\.$/, "")];
  if (u) return { qty, unit: u, rawUnit: rest, raw };
  return { qty: null, unit: "", rawUnit: "", raw }; // "3 boneless, skinless", "8 oz pkg" etc: leave alone
}

function family(a: Amount): string {
  if (a.qty === null) return "raw:" + a.raw.toLowerCase();
  if (VOL[a.unit]) return "vol";
  if (WT[a.unit]) return "wt";
  return "u:" + a.unit;
}
const base = (a: Amount) => a.qty! * (VOL[a.unit] ?? WT[a.unit] ?? 1);

function fmtTotal(fam: string, total: number, unit: string, rawFallback: string): string {
  if (fam === "vol") {
    if (total >= 12 && niceFrac(total / 48, 0.02, CUP_FRACS)) return `${niceFrac(total / 48, 0.02, CUP_FRACS)} c`;
    if (total >= 3 && niceFrac(total / 3, 0.02)) return `${fmtQty(total / 3)} Tbsp`;
    return `${fmtQty(total)} tsp`;
  }
  if (fam === "wt") return total >= 16 && niceFrac(total / 16) ? `${fmtQty(total / 16)} lb` : `${fmtQty(total)} oz`;
  if (fam.startsWith("u:") && /^\d/.test(unit)) return total === 1 ? unit : `${fmtQty(total)} × ${unit}`;
  if (fam.startsWith("u:")) {
    const q = total;
    const word = q > 1 && PLURAL[unit] ? PLURAL[unit] : unit;
    return [fmtQty(q), word].filter(Boolean).join(" ");
  }
  return rawFallback;
}

/** Multiply an amount string by a factor, e.g. ("1 1/2 c", 2) -> "3 c". */
export function scaleAmount(amount: string, f: number): string {
  if (f === 1) return amount;
  const a = parseAmount(amount);
  if (a.qty === null || a.unit.includes(" ")) return amount;
  const q = a.qty * f;
  const word = a.rawUnit && q > 1 && PLURAL[a.unit] && !/s$/i.test(a.rawUnit) ? PLURAL[a.unit] : a.rawUnit;
  return [fmtQty(q), word].filter(Boolean).join(" ");
}

/* ---------- names ---------- */

const PREP = /\b(optional|chopped|diced|minced|sliced|shredded|grated|fresh|freshly|finely|roughly|softened|melted|cooked|uncooked|crushed|peeled|drained|rinsed|packed|divided|room temperature|boneless|skinless|extra)\b/g;
export function nameKey(item: string): string {
  const base = item.toLowerCase().replace(/\([^)]*\)/g, " ");
  const tidy = (t: string) => t.replace(PREP, " ").replace(/\b(a|an|the|of)\b/g, " ").replace(/[^a-z0-9' -]/g, " ").replace(/\s+/g, " ").trim();
  // "shredded, cooked chicken": the first comma part is only prep words, so use the next one
  let s = "";
  for (const part of base.split(",")) { s = tidy(part); if (s) break; }
  // "ground beef or chicken" -> "ground beef", but keep "small or medium pasta shells"
  const alt = s.split(" or ");
  if (alt.length > 1 && alt[0].split(" ").length >= 2) s = alt[0];
  else s = s.replace(/\b(\w+) or (\w+)\b/, "$2");
  s = s.split(" ").map((w) => w.length > 3 && /ies$/.test(w) ? w.slice(0, -3) + "y" : /(oes|ches|shes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) && !/(ss|us)$/.test(w) ? w.slice(0, -1) : w).join(" ");
  return s;
}

/** "1 1/2 c flour" -> { amount: "1 1/2 c", item: "flour" }. For hand-typed list items. */
export function splitLine(text: string): { amount: string; item: string } {
  const t = clean(text);
  const pk = t.match(/^(?:(\d+)\s*[×x]\s*)?(\d+(?:\.\d+)?\s*(?:oz|lb)\s+(?:can|jar|box|bag|pkg|package|bottle|carton)s?)\s+(.+)$/i);
  if (pk) return { amount: (pk[1] ? pk[1] + " × " : "") + pk[2], item: pk[3] };
  const m = t.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s+((?:\d+\s+)?(?:[a-zA-Z]+)))?\s+(.+)$/);
  if (!m) return { amount: "", item: t };
  const pack = m[2] && /^\d+\s+/.test(m[2]);
  if (pack) return { amount: "", item: t };
  const unitOk = m[2] && UNIT_ALIAS[m[2].toLowerCase()];
  if (m[2] && !unitOk) return { amount: m[1], item: `${m[2]} ${m[3]}` };
  return { amount: [m[1], m[2]].filter(Boolean).join(" "), item: m[3] };
}

/* ---------- merging into a list ---------- */

const line = (amount: string, item: string) => [amount, item].filter(Boolean).join(" ");

function mergeKey(amount: string, item: string) {
  const a = parseAmount(amount);
  return { a, key: nameKey(item) + "|" + family(a) };
}

/**
 * Adds ingredients to a list's items, combining anything that is the same food.
 * Items already checked off are left alone.
 */
export function mergeIngredients(items: ListItem[], add: { amount: string; item: string; from?: string }[], newId: () => string): ListItem[] {
  const out = items.map((i) => ({ ...i }));
  const index = new Map<string, number>();
  const meta = new Map<number, { a: Amount; item: string }>();
  const register = (i: ListItem, n: number) => {
    if (i.done) return;
    const { amount, item } = splitLine(i.text);
    const { a, key } = mergeKey(amount, item);
    if (key.startsWith("|")) return;
    if (!index.has(key)) { index.set(key, n); meta.set(n, { a, item }); }
  };
  out.forEach(register);
  for (const ing of add) {
    const { a, key } = mergeKey(ing.amount, ing.item);
    const at = index.get(key);
    if (at === undefined || key.startsWith("|")) {
      out.push({ id: newId(), done: false, from: ing.from, text: line(ing.amount, ing.item) });
      if (!key.startsWith("|")) { index.set(key, out.length - 1); meta.set(out.length - 1, { a, item: ing.item }); }
      continue;
    }
    const cur = out[at], m = meta.get(at)!;
    const fam = key.split("|")[1];
    let text = cur.text;
    if (a.qty !== null && m.a.qty !== null) {
      const total = base(m.a) + base(a);
      const amt = fmtTotal(fam, total, m.a.unit, "");
      const nm = fam.startsWith("u:") && !/^\d/.test(m.a.unit) && m.a.unit !== "clove" && total > 1 && !/s\b/.test(m.item.split(",")[0]) && /s\b/.test(ing.item.split(",")[0]) ? ing.item : m.item;
      text = line(amt, nm);
      meta.set(at, { a: parseAmount(amt), item: nm });
    }
    const froms = new Set((cur.from || "").split(", ").filter(Boolean));
    (ing.from || "").split(", ").filter(Boolean).forEach((f) => froms.add(f));
    out[at] = { ...cur, text, from: [...froms].join(", ") || undefined };
  }
  return out;
}

/** Re-run the merge over a whole list (for lists built before combining existed). */
export function combineList(items: ListItem[], newId: () => string): ListItem[] {
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const adds = open.map((i) => ({ ...splitLine(i.text), from: i.from }));
  // multi-source "from" strings stay intact on first insert
  const merged = mergeIngredients([], adds, newId);
  // keep original ids/text for items that did not combine
  return [...merged, ...done];
}

/* ---------- aisles ---------- */

export const AISLES = ["Produce", "Meat & Seafood", "Dairy & Eggs", "Bakery", "Frozen", "Baking", "Pantry", "Spices & Oils", "Other"] as const;
const RULES: [typeof AISLES[number], RegExp][] = [
  ["Produce", /\b(bell pepper|green pepper|red pepper(?! flake)|sweet pepper|jalape[^\s,]*|poblano|banana pepper|veggies?|vegetables?)\b/],
  ["Frozen", /\bfrozen\b|ice cream/],
  ["Spices & Oils", /\b(salt|pepper flakes|black pepper|ground pepper|ground cloves|pepper|cinnamon|nutmeg|oregano|paprika|cumin|chili powder|garlic powder|onion powder|seasoning|italian seasoning|thyme|rosemary|sage|bay leaf|cayenne|curry|dill weed|poppy seed|extract|oil|cooking spray|vinegar)\b/],
  ["Pantry", /\b(soup|broth|stock|bouillon|peanut butter|coconut milk|sauce|salsa|ketchup|catsup|mustard|mayo|mayonnaise|dressing|beans|pasta|noodles?|macaroni|spaghetti|penne|lasagna|tortellini|rice|quinoa|couscous|honey|syrup|jelly|jam|crackers?|saltines?|potato chips|tortilla chips|corn chips|cereal|juice|olives|pickles?|stuffing|breadcrumbs?|panko|nuts?|pecans?|walnuts?|almonds?|raisins|marshmallows?|pineapple|applesauce|pumpkin|tomato paste|diced tomato|rotel|water|wine|chil[ie] paste|hot sauce|redhot|taco (?:dip )?mix|dip mix|green chiles|chiles|chilies)\b/],
  ["Meat & Seafood", /\b(chicken|beef|pork|bacon|sausage|turkey|ham|steak|roast|shrimp|salmon|fish|tuna|hot dogs?|meatballs?|ribs|brisket|lamb|pepperoni|kielbasa|hamburger|crab\w*|meat sticks?|lobster|scallops)\b/],
  ["Bakery", /\b(bread|buns?|rolls?|tortillas?|biscuits?|pita|bagels?|crust|croissants?|naan)\b/],
  ["Dairy & Eggs", /\b(milk|cream|half and half|cheese|cheddar|mozzarella|parmesan|ricotta|butter|margarine|eggs?|yogurt|sour cream|buttermilk|cool whip|whipped topping|swiss|parmigiano|provolone|feta|gouda|brie|laughing cow)\b/],
  ["Baking", /\b(flour|sugar|baking|yeast|vanilla|chocolate|cocoa|powdered|molasses|shortening|cornstarch|oats?|oatmeal|sprinkles|brown sugar|gelatin|pudding|cake mix|graham)\b/],
  ["Produce", /\b(onions?|garlic|potato(?:es)?|tomato(?:es)?|lettuce|spinach|carrots?|celery|bell|jalape\w+|lemons?|limes?|apples?|bananas?|broccoli|mushrooms?|cucumbers?|basil|parsley|cilantro|corn|zucchini|squash|cabbage|avocados?|ginger|scallions?|green onions?|chives|berries|strawberr\w+|blueberr\w+|oranges?|peppers?|kale|asparagus|cauliflower|peas|green beans|sweet potato|herbs?|greens|salad|fruit)\b/],
];
export function aisleOf(item: string): typeof AISLES[number] {
  const s = nameKey(item) + " " + item.toLowerCase();
  for (const [a, re] of RULES) if (re.test(s)) return a;
  return "Other";
}

/* ---------- pantry ---------- */

const PANTRY_NOISE = /\b(all-purpose|granulated|white|kosher|table|sea|black|extra-virgin|extra virgin|plain|unsalted)\b/g;
/** Looser key for "do I already have this at home". "kosher salt" and "salt" match. */
export const pantryKey = (item: string) => nameKey(item).replace(PANTRY_NOISE, " ").replace(/\s+/g, " ").trim();

/** True when every part of the ingredient ("salt and pepper") is in the pantry. */
export function inPantry(item: string, keys: Set<string>): boolean {
  if (!keys.size) return false;
  const parts = pantryKey(item).split(/ and /).map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => keys.has(p));
}

/* ---------- ingredients mentioned in a step ---------- */

const stem = (w: string) => (w.length > 3 && /ies$/.test(w) ? w.slice(0, -3) + "y" : /(oes|ches|shes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) && !/(ss|us)$/.test(w) ? w.slice(0, -1) : w);
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9' -]/g, " ").split(/\s+/).filter(Boolean).map(stem);

const GENERIC = new Set(["sauce", "cheese", "mix", "mixture", "powder", "paste", "seasoning", "soup", "juice", "bread", "cream", "baking", "sheet", "brown", "sweet", "black", "green", "red", "hot", "light", "dark", "heavy", "dry", "sour", "ground", "whole", "dried", "large", "small", "medium", "white", "yellow", "mini", "lean", "frozen", "canned", "plain"]);

/**
 * Which ingredients does this step talk about? Matches the full name ("chicken broth"),
 * or a distinctive word of it ("chicken" for "chicken breasts") when no other ingredient
 * shares that word. Generic words like "sauce" or "cheese" never match on their own,
 * because a wrong amount is worse than a missing one.
 */
export function ingredientsInStep(step: string, ings: { amount: string; item: string }[]): number[] {
  const text = " " + words(step).join(" ") + " ";
  const keys = ings.map((i) => nameKey(i.item).split(/ and /).map((x) => x.trim()).filter(Boolean));
  const cands = keys.map((ps) => {
    const set = new Set<string>();
    ps.forEach((p) => {
      const w = p.split(" ");
      w.forEach((x) => x.length >= 4 && !GENERIC.has(x) && set.add(x));
      const last = w[w.length - 1];
      if (last && last.length >= 3 && !GENERIC.has(last)) set.add(last);
    });
    return set;
  });
  const owners = new Map<string, number>();
  cands.forEach((c) => c.forEach((w) => owners.set(w, (owners.get(w) || 0) + 1)));
  const out: number[] = [];
  keys.forEach((ps, n) => {
    const full = ps.some((p) => p && text.includes(" " + p + " "));
    const loose = [...cands[n]].some((w) => owners.get(w) === 1 && text.includes(" " + w + " "));
    if (full || loose) out.push(n);
  });
  return out;
}

/* ---------- shopping-list wording ---------- */

// Where the cooking instructions start in an ingredient line ("black beans drained and soaked…").
const PREP_TAIL = /\s+(?:-|–|—)\s.*$|\s+(?:drained|rinsed|soaked|cut|trimmed|thawed|softened|melted|beaten|divided|peeled|seeded|halved|quartered|cubed|juiced|zested|at room temperature|room temperature|for (?:serving|garnish|topping|the|frying|dusting|greasing)|to taste|plus more|or more|or to taste|if desired|optional|such as|about|approx\.?|approximately|(?:diced|chopped|minced|sliced|shredded|grated|crushed) (?:into|in|finely|thinly|roughly))\b.*$/i;
const NUM_WORDS: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", a: "1", an: "1" };

/** "large sweet potato, diced into ½-inch cubes (approx. 1 pound)" -> "large sweet potato". */
export function shopItem(item: string): string {
  let s = clean(item).replace(/\((\d[\d./ ]*\s*(?:oz|ounces?|lbs?|pounds?|g|ml)\.?)\)/gi, "$1").replace(/\([^)]*\)?/g, " ").replace(/\[[^\]]*\]/g, " ").replace(/\*+/g, "");
  const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  // "boneless, skinless chicken": a first part that is only describing words joins the next one
  const onlyPrep = (p: string) => !p.toLowerCase().replace(PREP, " ").replace(/\b(and|or)\b/g, " ").trim();
  let k = 0;
  while (k < parts.length - 1 && onlyPrep(parts[k])) k++;
  s = parts.slice(0, k + 1).join(" ") || s;
  s = s.replace(PREP_TAIL, "").replace(/\s+(and|or|plus|with)$/i, "").replace(/\s+/g, " ").trim();
  return s || clean(item);
}

/** One shopping-list line from an ingredient, without the cooking instructions. */
export function shopLine(amount: string, item: string, withAmount = true): { amount: string; item: string } {
  // "for serving, as desired: tortillas, avocado…" is a list of optional toppings, not something to buy as written
  if (/^\s*(for (serving|garnish|topping)|to serve|optional toppings|toppings?\s*:|serving suggestions?)/i.test(item)) return { amount: "", item: "" };
  let a = clean(amount || "");
  let it = shopItem(item);
  // "one 14-ounce can black beans" -> amount "1", item "14-ounce can black beans"
  const w = it.match(/^(one|two|three|four|five|six)\s+(.+)$/i);
  if (!a && w) { a = NUM_WORDS[w[1].toLowerCase()]; it = w[2]; }
  if (!a) { const sp = splitLine(it); if (sp.amount) { a = sp.amount; it = sp.item; } }
  // "2 lime" -> "2 limes"
  const q = parseAmount(a);
  if (q.qty !== null && q.qty > 1 && !q.unit && /^[a-z]+$/i.test(it) && !/s$/i.test(it)) it += /(o|ch|sh|x)$/i.test(it) ? "es" : "s";
  if (withAmount) return { amount: a, item: it };
  return { amount: "", item: it.replace(/^\d[\d./ ]*[-\s]?(?:oz|ounces?|ounce|lbs?|pounds?|g|ml)\.?\s+/i, "").replace(/^(?:cans?|jars?|box(?:es)?|bags?|packages?|pkgs?|bottles?|cartons?)\s+(?:of\s+)?/i, "").replace(/^(large|medium|small)\s+/i, "") };
}

/** Shorten every open recipe item on a list to just the food (and amount), then combine duplicates. */
export function tidyList(items: ListItem[], newId: () => string): ListItem[] {
  const tidied = items.map((i) => {
    if (i.done || !i.from) return i; // only items that came from a recipe; typed items stay as written
    const { amount, item } = splitLine(i.text);
    const s = shopLine(amount, item);
    return s.item ? { ...i, text: [s.amount, s.item].filter(Boolean).join(" ") } : i;
  });
  return combineList(tidied, newId);
}
