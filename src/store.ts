import { useSyncExternalStore } from "react";
import type { Recipe, RecipeDraft, ShoppingList } from "./types";
import { merge, type Data } from "./merge";

const KEY = "kk.v1";
const listeners = new Set<() => void>();
let onChange: (() => void) | null = null;

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); return { recipes: s.recipes || [], lists: s.lists || [], deleted: s.deleted || {} }; }
  } catch { /* ignore corrupt data */ }
  return { recipes: [], lists: [], deleted: {} };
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

export const actions = {
  addRecipe(d: RecipeDraft): string {
    const r: Recipe = { ...d, id: uid(), favorite: false, createdAt: now(), updatedAt: now() };
    set({ ...state, recipes: [r, ...state.recipes] });
    return r.id;
  },
  updateRecipe(id: string, patch: Partial<Recipe>) {
    set({ ...state, recipes: state.recipes.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now() } : r)) });
  },
  deleteRecipe(id: string) {
    set({
      recipes: state.recipes.filter((r) => r.id !== id),
      lists: state.lists.map((l) => (l.meals.includes(id) ? { ...l, meals: l.meals.filter((m) => m !== id), updatedAt: now() } : l)),
      deleted: { ...state.deleted, [id]: now() },
    });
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
      const items = r.ingredients.map((i) => ({
        id: uid(), done: false, from: r.title, text: [i.amount, i.item].filter(Boolean).join(" "),
      }));
      return { ...l, meals: [...l.meals, recipeId], items: [...l.items, ...items] };
    });
  },
  exportJSON(): string { return JSON.stringify(state, null, 2); },
  importJSON(text: string) {
    const s = JSON.parse(text);
    if (!Array.isArray(s.recipes) || !Array.isArray(s.lists)) throw new Error("Not a Keri's Kitchen backup");
    set(merge(state, { recipes: s.recipes, lists: s.lists, deleted: s.deleted || {} }));
  },
};
