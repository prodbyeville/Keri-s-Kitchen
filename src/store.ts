import { useSyncExternalStore } from "react";
import type { Ingredient, PlanEntry, Recipe, RecipeDraft, ShoppingList } from "./types";
import { merge, type Data } from "./merge";
import { idbGet, idbSet } from "./persist";
import { mergeIngredients, combineList, scaleAmount, inPantry, pantryKey, shopLine, tidyList, splitLine } from "./ingredients";
import { iso, weekStart } from "./dates";

const KEY = "kk.v1";
const listeners = new Set<() => void>();
let onChange: (() => void) | null = null;

const empty = (): Data => ({ recipes: [], lists: [], plan: [], deleted: {} });
const clean = (s: Partial<Data>): Data => ({ recipes: s.recipes || [], lists: s.lists || [], plan: s.plan || [], deleted: s.deleted || {} });

let state: Data = empty();
let useIdb = true;
let saving: Promise<void> = Promise.resolve();
let warned = false;

/** Loads the book before the app first draws. Older versions kept it in localStorage: move it over once. */
export async function initStore() {
  let old: Data | null = null;
  try { const raw = localStorage.getItem(KEY); if (raw) old = clean(JSON.parse(raw)); } catch { /* corrupt or unreadable */ }
  try {
    const saved = await idbGet<Data>(KEY);
    state = saved ? clean(saved) : old || empty();
    if (old) state = merge(state, old);
    if (!saved || old) await idbSet(KEY, state);
    if (old) localStorage.removeItem(KEY); // frees the space that filled up
  } catch {
    useIdb = false; // very old browser or a locked-down mode: fall back to localStorage
    state = old || empty();
  }
}

function save() {
  const snapshot = state;
  if (useIdb) {
    saving = saving.then(() => idbSet(KEY, snapshot)).catch(() => {
      if (!warned) { warned = true; alert("This phone is out of space for recipes. Download a backup under More, then free up some space on the phone."); }
    });
    return;
  }
  try { localStorage.setItem(KEY, JSON.stringify(snapshot)); }
  catch { if (!warned) { warned = true; alert("Storage is full. Download a backup and remove some photos."); } }
}

function set(next: Data, silent = false) {
  state = next;
  save();
  listeners.forEach((l) => l());
  if (!silent) onChange?.();
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const getState = () => state;
export const replaceState = (d: Data, silent = true) => set(d, silent);
export const setChangeHandler = (fn: () => void) => { onChange = fn; };

// ---- Profiles: one shared recipe book, but each person has their own plan, lists, pantry and favorites.
export const PEOPLE = ["Ethan", "Keri", "Luke", "Coco", "Jaz", "Gram"];
const OWNER_BEFORE_PROFILES = "Keri"; // everything made before profiles existed was Keri's
const WHO_KEY = "kk.who";
let who = localStorage.getItem(WHO_KEY) || "";
export const getWho = () => who;
export function setWho(name: string) {
  who = name;
  localStorage.setItem(WHO_KEY, name);
  listeners.forEach((l) => l());
}
export const ownerOf = (x: { owner?: string }) => x.owner || OWNER_BEFORE_PROFILES;
const favBy = (r: Recipe) => r.favoriteBy ?? (r.favorite ? [OWNER_BEFORE_PROFILES] : []);
/** Whether list items get amounts ("2 c cheddar") or just the food ("cheddar"). Remembered per device. */
export const amountsOn = () => localStorage.getItem("kk.amounts") !== "0";
export const setAmountsOn = (on: boolean) => localStorage.setItem("kk.amounts", on ? "1" : "0");
export const isPantry = (l: ShoppingList) => l.kind === "pantry";
/** The Weekly list: things bought every week. Items stay; checks clear when a new week starts. */
export const isStaples = (l: ShoppingList) => l.kind === "staples";
export const isSpecial = (l: ShoppingList) => isPantry(l) || isStaples(l);
export const staplesId = () => "staples-" + who.toLowerCase();
const thisWeek = () => iso(weekStart(new Date()));
export const pantryId = () => (who === OWNER_BEFORE_PROFILES ? "pantry" : "pantry-" + who.toLowerCase());

/** What the signed-in person sees: their own lists and plan, lists others shared, and their own favorites. */
let viewCache: { state: Data; who: string; view: Data; recipes: Recipe[]; srcRecipes: Recipe[] } | null = null;
function view(): Data {
  if (viewCache && viewCache.state === state && viewCache.who === who) return viewCache.view;
  const recipes = viewCache && viewCache.srcRecipes === state.recipes && viewCache.who === who
    ? viewCache.recipes
    : state.recipes.map((r) => { const f = favBy(r).includes(who); return f === r.favorite ? r : { ...r, favorite: f }; });
  const v: Data = {
    ...state,
    recipes,
    lists: state.lists.filter((l) => ownerOf(l) === who || (l.shared && !isPantry(l))),
    plan: state.plan.filter((p) => ownerOf(p) === who),
  };
  viewCache = { state, who, view: v, recipes, srcRecipes: state.recipes };
  return v;
}

export function useStore(): Data {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, view);
}
export function useWho(): string {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, getWho);
}

const now = () => Date.now();
export const pantryKeys = (lists: ShoppingList[]) => new Set((lists.find((l) => isPantry(l) && ownerOf(l) === who)?.items || []).map((i) => pantryKey(i.text)));

export const actions = {
  addRecipe(d: RecipeDraft): string {
    const r: Recipe = { ...d, id: uid(), favorite: false, createdAt: now(), updatedAt: now() };
    set({ ...state, recipes: [r, ...state.recipes] });
    return r.id;
  },
  /** Combines recipes that were imported in pieces into the first one, then deletes the rest. */
  mergeRecipes(ids: string[], title: string): string {
    const rs = ids.map((id) => state.recipes.find((r) => r.id === id)).filter((r): r is Recipe => !!r);
    if (rs.length < 2) return ids[0];
    const [base] = rs;
    const uniq = <T,>(xs: T[], key: (x: T) => string) => { const seen = new Set<string>(); return xs.filter((x) => { const k = key(x); return k && !seen.has(k) && (seen.add(k), true); }); };
    const first = <K extends keyof Recipe>(k: K) => rs.map((r) => r[k]).find((v) => v !== undefined && v !== "" && v !== 0);
    const merged: Partial<Recipe> = {
      title: title.trim() || base.title,
      description: first("description") as string | undefined,
      category: first("category") as string | undefined,
      servings: first("servings") as string | undefined,
      prepMin: first("prepMin") as number | undefined,
      cookMin: first("cookMin") as number | undefined,
      image: first("image") as string | undefined,
      by: first("by") as string | undefined,
      tags: [...new Set(rs.flatMap((r) => r.tags))],
      ingredients: uniq(rs.flatMap((r) => r.ingredients), (i) => `${i.amount}|${i.item}`.toLowerCase().trim()),
      steps: uniq(rs.flatMap((r) => r.steps), (s) => s.toLowerCase().trim()),
      notes: [...new Set(rs.map((r) => r.notes?.trim()).filter(Boolean))].join("\n\n"),
      favoriteBy: [...new Set(rs.flatMap(favBy))],
    };
    actions.updateRecipe(base.id, merged);
    // Point plans and lists at the kept recipe before removing the others.
    const others = new Set(rs.slice(1).map((r) => r.id));
    set({ ...state,
      plan: state.plan.map((p) => (others.has(p.recipeId) ? { ...p, recipeId: base.id, updatedAt: now() } : p)),
      lists: state.lists.map((l) => (l.meals.some((m) => others.has(m)) ? { ...l, meals: [...new Set(l.meals.map((m) => (others.has(m) ? base.id : m)))], updatedAt: now() } : l)),
    });
    others.forEach((id) => actions.deleteRecipe(id));
    return base.id;
  },
  updateRecipe(id: string, patch: Partial<Recipe>) {
    set({ ...state, recipes: state.recipes.map((r) => {
      if (r.id !== id) return r;
      const { favorite, ...rest } = patch;
      const next = { ...r, ...rest, updatedAt: now() };
      // Favorites belong to whoever is signed in, not to the shared recipe.
      if (favorite !== undefined && favorite !== favBy(r).includes(who)) next.favoriteBy = favorite ? [...favBy(r), who] : favBy(r).filter((n) => n !== who);
      return next;
    }) });
  },
  deleteRecipe(id: string) {
    const gone = state.plan.filter((p) => p.recipeId === id);
    set({
      plan: state.plan.filter((p) => p.recipeId !== id),
      recipes: state.recipes.filter((r) => r.id !== id),
      lists: state.lists.map((l) => (l.meals.includes(id) ? { ...l, meals: l.meals.filter((m) => m !== id), updatedAt: now() } : l)),
      deleted: { ...state.deleted, [id]: now(), ...Object.fromEntries(gone.map((g) => [g.id, now()])) },
    });
  },
  /** recipeId "" with text for a typed meal like "Eat out" or "Homemade pizza". */
  addToPlan(recipeId: string, date: string, meal: string, text?: string) {
    const e: PlanEntry = { id: uid(), recipeId, date, meal, owner: who, createdAt: now(), updatedAt: now(), ...(text ? { text } : {}) };
    set({ ...state, plan: [...state.plan, e] });
  },
  removeFromPlan(id: string) {
    set({ ...state, plan: state.plan.filter((p) => p.id !== id), deleted: { ...state.deleted, [id]: now() } });
  },
  addItemsToList(listId: string, recipeId: string, ings: Ingredient[], scale = 1) {
    const r = state.recipes.find((x) => x.id === recipeId);
    actions.updateList(listId, (l) => ({
      ...l,
      meals: l.meals.includes(recipeId) ? l.meals : [...l.meals, recipeId],
      items: mergeIngredients(l.items, ings.map((i) => ({ ...shopLine(scaleAmount(i.amount, scale), i.item, amountsOn()), from: r?.title })).filter((i) => i.item), uid),
    }));
  },
  /** Opens (or makes) the signed-in person's Weekly list. */
  ensureStaples(): string {
    const id = staplesId();
    if (!state.lists.some((l) => l.id === id)) {
      set({ ...state, lists: [...state.lists, { id, kind: "staples", name: "Weekly", owner: who, weekOf: thisWeek(), meals: [], items: [], createdAt: now(), updatedAt: now() }] });
    }
    return id;
  },
  /** Unchecks everything on the Weekly list once a new week (Sunday) begins. */
  freshWeek(id: string) {
    const l = state.lists.find((x) => x.id === id);
    if (!l || !isStaples(l) || l.weekOf === thisWeek()) return;
    actions.updateList(id, (x) => ({ ...x, weekOf: thisWeek(), items: x.items.map((i) => (i.done ? { ...i, done: false } : i)) }));
  },
  /** Copies the Weekly items into another list, combining with what's already there. */
  addStaplesTo(listId: string): number {
    const st = state.lists.find((x) => x.id === staplesId());
    const add = (st?.items || []).map((i) => ({ ...splitLine(i.text), from: "Weekly" }));
    if (!add.length) return 0;
    actions.updateList(listId, (l) => ({ ...l, items: mergeIngredients(l.items, add, uid) }));
    return add.length;
  },
  tidyList(listId: string) {
    actions.updateList(listId, (l) => ({ ...l, items: tidyList(l.items, uid) }));
  },
  combineDuplicates(listId: string) {
    actions.updateList(listId, (l) => ({ ...l, items: combineList(l.items, uid) }));
  },
  createList(name: string, meals: string[] = []): string {
    const l: ShoppingList = { id: uid(), name, owner: who, meals: [], items: [], createdAt: now(), updatedAt: now() };
    set({ ...state, lists: [l, ...state.lists] });
    meals.forEach((m) => actions.addRecipeToList(l.id, m));
    return l.id;
  },
  updateList(id: string, fn: (l: ShoppingList) => ShoppingList) {
    const deleted = { ...state.deleted };
    const lists = state.lists.map((l) => {
      if (l.id !== id) return l;
      const next = fn(l);
      // Mark removed items so another phone's older copy of this list can't bring them back.
      const kept = new Set(next.items.map((i) => i.id));
      l.items.forEach((i) => { if (!kept.has(i.id)) deleted[i.id] = now(); });
      return { ...next, updatedAt: now() };
    });
    set({ ...state, lists, deleted });
  },
  deleteList(id: string) { set({ ...state, lists: state.lists.filter((l) => l.id !== id), deleted: { ...state.deleted, [id]: now() } }); },
  addRecipeToList(listId: string, recipeId: string) {
    const r = state.recipes.find((x) => x.id === recipeId);
    if (!r) return;
    actions.updateList(listId, (l) => {
      if (l.meals.includes(recipeId)) return l;
      const keys = pantryKeys(state.lists);
      const add = r.ingredients.filter((i) => !inPantry(i.item, keys)).map((i) => ({ ...shopLine(i.amount, i.item, amountsOn()), from: r.title })).filter((i) => i.item);
      return { ...l, meals: [...l.meals, recipeId], items: mergeIngredients(l.items, add, uid) };
    });
  },
  addPantry(texts: string[]) {
    const have = pantryKeys(state.lists);
    const fresh = texts.map((t) => t.trim()).filter((t) => t && !have.has(pantryKey(t)));
    if (!fresh.length) return;
    const items = fresh.map((text) => ({ id: uid(), text, done: false }));
    const pid = pantryId();
    if (state.lists.some((l) => l.id === pid)) actions.updateList(pid, (l) => ({ ...l, items: [...l.items, ...items] }));
    else set({ ...state, lists: [...state.lists, { id: pid, kind: "pantry", name: "Pantry", owner: who, meals: [], items, createdAt: now(), updatedAt: now() }] });
  },
  removePantry(itemId: string) { actions.updateList(pantryId(), (l) => ({ ...l, items: l.items.filter((i) => i.id !== itemId) })); },
  exportJSON(): string { return JSON.stringify(state, null, 2); },
  importJSON(text: string) {
    const s = JSON.parse(text);
    if (!Array.isArray(s.recipes) || !Array.isArray(s.lists)) throw new Error("Not a Keri's Kitchen backup");
    set(merge(state, { recipes: s.recipes, lists: s.lists, plan: s.plan || [], deleted: s.deleted || {} }));
  },
};
