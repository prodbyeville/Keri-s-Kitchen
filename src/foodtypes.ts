import type { Recipe } from "./types";

// Works out the "type of food" from a recipe's title, tags and ingredients, so filters stay smart
// without anyone having to tag by hand. Broth, stock and cream-of-chicken soup don't count as chicken.
const clean = (t: string) =>
  t.toLowerCase()
    .replace(/(chicken|beef|turkey|pork|vegetable)\s+(broth|stock|bouillon|base)/g, " ")
    .replace(/cream of (chicken|celery|mushroom)( soup)?/g, " ")
    .replace(/\bbouillon\b/g, " ");

const RULES: [string, RegExp][] = [
  ["Chicken", /\bchicken\b/],
  ["Beef", /\bbeef\b|hamburger|\bsteak\b|brisket/],
  ["Pork", /\bpork\b|\bham\b/],
  ["Turkey", /\bturkey\b/],
  ["Seafood", /\bcrab|shrimp|salmon|\bfish\b|\btuna\b|scallop/],
  ["Pasta", /pasta|noodle|macaroni|penne|lasagna|spaghetti|tortellini|\bshells\b|\budon\b|\bziti\b/],
  ["Rice & Grains", /\brice\b|\boats\b|quinoa|couscous|grits/],
  ["Potatoes", /potato/],
];
const MEAT = /chicken|beef|hamburger|steak|pork|\bham\b|bacon|sausage|turkey|crab|shrimp|salmon|\bfish\b|tuna|meatball|pepperoni|\bmeat\b/;

export const FOOD_TYPES = [...RULES.map(([n]) => n), "Meatless"];

const cache = new WeakMap<Recipe, string[]>();
export function foodTypes(r: Recipe): string[] {
  const hit = cache.get(r);
  if (hit) return hit;
  const text = clean([r.title, ...r.tags, ...r.ingredients.map((i) => i.item)].join(" | "));
  const out = RULES.filter(([, re]) => re.test(text)).map(([n]) => n);
  if (!MEAT.test(text) && !["Dessert", "Drink", "Other"].includes(r.course)) out.push("Meatless");
  cache.set(r, out);
  return out;
}

// ---- offline "what can I make?" matching (used when the AI service isn't reachable) ----
const STAPLES = /^(salt|pepper|water|oil|olive oil|vegetable oil|butter|sugar|flour|cooking spray|salt and pepper)$/;
const STOP = new Set(["i", "have", "has", "the", "a", "an", "and", "or", "some", "of", "with", "this", "week", "got", "also", "lots", "bunch", "pack", "pound", "pounds", "lb", "lbs", "in", "my", "fridge", "freezer", "pantry", "is", "are", "there", "we", "need", "to", "use"]);
const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/(es|s)$/, "");

export interface Suggestion { id: string; reason: string; missing: string[] }

export function localSuggest(have: string, recipes: Recipe[]): Suggestion[] {
  const words = [...new Set(have.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem))];
  if (!words.length) return [];
  const wantsSweet = /cake|cookie|dessert|chocolate|sweet|\bpie\b/.test(have.toLowerCase());
  return recipes
    .map((r) => {
      const used = new Set<string>();
      const missing: string[] = [];
      for (const i of r.ingredients) {
        const name = i.item.toLowerCase();
        const w = words.find((x) => name.includes(x));
        if (w) used.add(w);
        else if (!STAPLES.test(name.trim())) missing.push(i.item);
      }
      const title = r.title.toLowerCase();
      words.forEach((w) => title.includes(w) && used.add(w));
      return { r, used: [...used], missing, score: used.size * 3 - missing.length * 0.3 };
    })
    .filter((x) => x.used.length > 0 && (wantsSweet || !["Dessert", "Drink"].includes(x.r.course)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => ({ id: x.r.id, reason: `Uses your ${x.used.join(", ")}.`, missing: x.missing.slice(0, 8) }));
}
