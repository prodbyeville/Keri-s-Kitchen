import { useState } from "react";
import { actions, useStore, PANTRY_ID } from "./store";

/** Bottom sheet: pick an existing shopping list or name a new one. */
export function ListPicker({ title = "Add to which list?", newName = "Groceries", onPick, onClose }: {
  title?: string; newName?: string; onPick: (listId: string, name: string) => void; onClose: () => void;
}) {
  const { lists: all } = useStore();
  const lists = all.filter((l) => l.id !== PANTRY_ID);
  const [creating, setCreating] = useState(!lists.length);
  const [name, setName] = useState(newName);
  const create = () => {
    const n = name.trim();
    if (!n) return;
    onPick(actions.createList(n), n);
  };
  return (
    <div className="sheet" onClick={onClose}>
      <div className="sheet-in" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div className="sheet-list">
          {lists.map((l) => (
            <button key={l.id} className="row" onClick={() => onPick(l.id, l.name)}>
              <span>{l.name}</span>
              <span className="muted">{l.items.filter((i) => !i.done).length} item{l.items.filter((i) => !i.done).length === 1 ? "" : "s"}</span>
            </button>
          ))}
          {creating ? (
            <form className="addrow newlist" onSubmit={(e) => { e.preventDefault(); create(); }}>
              <input autoFocus aria-label="New list name" value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()} />
              <button className="btn small" disabled={!name.trim()}>Create</button>
            </form>
          ) : (
            <button className="row strong" onClick={() => setCreating(true)}>＋ New list</button>
          )}
        </div>
        <button className="link" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
