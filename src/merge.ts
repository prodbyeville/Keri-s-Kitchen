import type { PlanEntry, Recipe, ShoppingList } from "./types";

export interface Data { recipes: Recipe[]; lists: ShoppingList[]; plan: PlanEntry[]; deleted: Record<string, number> }
type Item = { id: string; createdAt: number; updatedAt?: number };
const ts = (x: Item) => x.updatedAt ?? x.createdAt ?? 0;

function mergeItems<T extends Item>(a: T[], b: T[], del: Record<string, number>, both?: (newer: T, older: T) => T): T[] {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) {
    const cur = m.get(x.id);
    if (!cur) m.set(x.id, x);
    else if (both) m.set(x.id, ts(x) > ts(cur) ? both(x, cur) : both(cur, x));
    else if (ts(x) > ts(cur)) m.set(x.id, x);
  }
  return [...m.values()]
    .filter((x) => !(del[x.id] && del[x.id] >= ts(x)))
    .sort((p, q) => q.createdAt - p.createdAt || p.id.localeCompare(q.id));
}

/** Two copies of one list: the newer copy wins, but items someone else added meanwhile are kept,
 *  and items anyone removed stay removed (removals leave a delete marker). */
const listBoth = (del: Record<string, number>) => (newer: ShoppingList, older: ShoppingList): ShoppingList => {
  if (newer === older) return newer;
  const have = new Set(newer.items.map((i) => i.id));
  return { ...newer, items: [...newer.items, ...older.items.filter((i) => !have.has(i.id))].filter((i) => !del[i.id]) };
};

/** Last-write-wins per recipe/list, with delete markers so removals sync too. Symmetric and deterministic. */
export function merge(a: Data, b: Data): Data {
  const deleted: Record<string, number> = { ...(a.deleted || {}) };
  for (const [k, v] of Object.entries(b.deleted || {})) deleted[k] = Math.max(deleted[k] || 0, v);
  return {
    recipes: mergeItems(a.recipes || [], b.recipes || [], deleted),
    lists: mergeItems(a.lists || [], b.lists || [], deleted, listBoth(deleted)),
    plan: mergeItems(a.plan || [], b.plan || [], deleted),
    deleted,
  };
}
