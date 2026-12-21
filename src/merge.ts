import type { PlanEntry, Recipe, ShoppingList } from "./types";

export interface Data { recipes: Recipe[]; lists: ShoppingList[]; plan: PlanEntry[]; deleted: Record<string, number> }
type Item = { id: string; createdAt: number; updatedAt?: number };
const ts = (x: Item) => x.updatedAt ?? x.createdAt ?? 0;

function mergeItems<T extends Item>(a: T[], b: T[], del: Record<string, number>): T[] {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) {
    const cur = m.get(x.id);
    if (!cur || ts(x) > ts(cur)) m.set(x.id, x);
  }
  return [...m.values()]
    .filter((x) => !(del[x.id] && del[x.id] >= ts(x)))
    .sort((p, q) => q.createdAt - p.createdAt || p.id.localeCompare(q.id));
}

/** Last-write-wins per recipe/list, with delete markers so removals sync too. Symmetric and deterministic. */
export function merge(a: Data, b: Data): Data {
  const deleted: Record<string, number> = { ...(a.deleted || {}) };
  for (const [k, v] of Object.entries(b.deleted || {})) deleted[k] = Math.max(deleted[k] || 0, v);
  return {
    recipes: mergeItems(a.recipes || [], b.recipes || [], deleted),
    lists: mergeItems(a.lists || [], b.lists || [], deleted),
    plan: mergeItems(a.plan || [], b.plan || [], deleted),
    deleted,
  };
}
