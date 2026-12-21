import { useSyncExternalStore } from "react";
import type { Recipe, RecipeDraft, ShoppingList } from "./types";

interface State { recipes: Recipe[]; lists: ShoppingList[] }
const KEY = "kk.v1";
const listeners = new Set<() => void>();

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore corrupt data */ }
  return { recipes: [], lists: [] };
}

let state: State = load();

function set(next: State) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { alert("Storage is full. Export a backup and remove some photos."); }
  listeners.forEach((l) => l());
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function useStore(): State {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}

export const actions = {
  addRecipe(d: RecipeDraft): string {
    const r: Recipe = { ...d, id: uid(), favorite: false, createdAt: Date.now() };
    set({ ...state, recipes: [r, ...state.recipes] });
    return r.id;
  },
  updateRecipe(id: string, patch: Partial<Recipe>) {
    set({ ...state, recipes: state.recipes.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  },
  deleteRecipe(id: string) {
    set({
      recipes: state.recipes.filter((r) => r.id !== id),
      lists: state.lists.map((l) => ({ ...l, meals: l.meals.filter((m) => m !== id) })),
    });
  },
  createList(name: string, meals: string[] = []): string {
    const l: ShoppingList = { id: uid(), name, meals: [], items: [], createdAt: Date.now() };
    set({ ...state, lists: [l, ...state.lists] });
    meals.forEach((m) => actions.addRecipeToList(l.id, m));
    return l.id;
  },
  updateList(id: string, fn: (l: ShoppingList) => ShoppingList) {
    set({ ...state, lists: state.lists.map((l) => (l.id === id ? fn(l) : l)) });
  },
  deleteList(id: string) { set({ ...state, lists: state.lists.filter((l) => l.id !== id) }); },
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
    const s = JSON.parse(text) as State;
    if (!Array.isArray(s.recipes) || !Array.isArray(s.lists)) throw new Error("Not a Keri's Kitchen backup");
    const have = new Set(state.recipes.map((r) => r.id));
    set({ recipes: [...state.recipes, ...s.recipes.filter((r) => !have.has(r.id))], lists: [...state.lists, ...s.lists.filter((l) => !state.lists.some((x) => x.id === l.id))] });
  },
};
