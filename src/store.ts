import { useSyncExternalStore } from "react";
import type { Ingredient, PlanEntry, Recipe, RecipeDraft, ShoppingList } from "./types";
import { merge, type Data } from "./merge";
import { mergeIngredients, combineList, scaleAmount, inPantry, pantryKey } from "./ingredients";

const KEY = "kk.v1";
const listeners = new Set<() => void>();
let onChange: (() => void) | null = null;

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); return { recipes: s.recipes || [], lists: s.lists || [], plan: s.plan || [], deleted: s.deleted || {} }; }
  } catch { /* ignore corrupt data */ }
  return { recipes: [], lists: [], plan: [], deleted: {} };
}

let state: Data = load();

function set(next: Data, silent = false) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { alert("Storage is full. Download a backup and remove some photos."); }
  listeners.forEach((l) => l());
  if (!silent) onChange?.();
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const getState = () => state;
export const replaceState = (d: Data) => set(d, true);
export const setChangeHandler = (fn: () => void) => { onChange = fn; };

export function useStore(): Data {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}

const now = () => Date.now();
export const PANTRY_ID = "pantry";
export const pantryKeys = (lists: ShoppingList[]) => new Set((lists.find((l) => l.id === PANTRY_ID)?.items || []).map((i) => pantryKey(i.text)));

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
      favorite: rs.some((r) => r.favorite),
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
    set({ ...state, recipes: state.recipes.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now() } : r)) });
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
  addToPlan(recipeId: string, date: string, meal: string) {
    const e: PlanEntry = { id: uid(), recipeId, date, meal, createdAt: now(), updatedAt: now() };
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
      items: mergeIngredients(l.items, ings.map((i) => ({ amount: scaleAmount(i.amount, scale), item: i.item, from: r?.title })), uid),
    }));
  },
  combineDuplicates(listId: string) {
    actions.updateList(listId, (l) => ({ ...l, items: combineList(l.items, uid) }));
  },
  createList(name: string, meals: string[] = []): string {
    const l: ShoppingList = { id: uid(), name, meals: [], items: [], createdAt: now(), updatedAt: now() };
    set({ ...state, lists: [l, ...state.lists] });
    meals.forEach((m) => actions.addRecipeToList(l.id, m));
    return l.id;
  },
  updateList(id: string, fn: (l: ShoppingList) => ShoppingList) {
    set({ ...state, lists: state.lists.map((l) => (l.id === id ? { ...fn(l), updatedAt: now() } : l)) });
  },
  deleteList(id: string) { set({ ...state, lists: state.lists.filter((l) => l.id !== id), deleted: { ...state.deleted, [id]: now() } }); },
  addRecipeToList(listId: string, recipeId: string) {
    const r = state.recipes.find((x) => x.id === recipeId);
    if (!r) return;
    actions.updateList(listId, (l) => {
      if (l.meals.includes(recipeId)) return l;
      const keys = pantryKeys(state.lists);
      const add = r.ingredients.filter((i) => !inPantry(i.item, keys)).map((i) => ({ ...i, from: r.title }));
      return { ...l, meals: [...l.meals, recipeId], items: mergeIngredients(l.items, add, uid) };
    });
  },
  addPantry(texts: string[]) {
    const have = pantryKeys(state.lists);
    const fresh = texts.map((t) => t.trim()).filter((t) => t && !have.has(pantryKey(t)));
    if (!fresh.length) return;
    const items = fresh.map((text) => ({ id: uid(), text, done: false }));
    if (state.lists.some((l) => l.id === PANTRY_ID)) actions.updateList(PANTRY_ID, (l) => ({ ...l, items: [...l.items, ...items] }));
    else set({ ...state, lists: [...state.lists, { id: PANTRY_ID, kind: "pantry", name: "Pantry", meals: [], items, createdAt: now(), updatedAt: now() }] });
  },
  removePantry(itemId: string) { actions.updateList(PANTRY_ID, (l) => ({ ...l, items: l.items.filter((i) => i.id !== itemId) })); },
  exportJSON(): string { return JSON.stringify(state, null, 2); },
  importJSON(text: string) {
    const s = JSON.parse(text);
    if (!Array.isArray(s.recipes) || !Array.isArray(s.lists)) throw new Error("Not a Keri's Kitchen backup");
    set(merge(state, { recipes: s.recipes, lists: s.lists, plan: s.plan || [], deleted: s.deleted || {} }));
  },
};
