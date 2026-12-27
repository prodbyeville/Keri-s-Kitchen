import { useEffect, useState } from "react";
import { actions, uid, useStore } from "../store";
import { go } from "../router";
import { fmt } from "../dates";
import { isPantry, isSpecial, isStaples, ownerOf, staplesId, useWho } from "../store";
import { WhoLine } from "../Who";
import { AISLES, aisleOf, splitLine, tidyList } from "../ingredients";
import { cleanTitle } from "../byline";

export function Lists() {
  const all = useStore().lists;
  const lists = all.filter((l) => !isSpecial(l));
  const pantryN = all.find(isPantry)?.items.length || 0;
  const weekly = all.find(isStaples);
  const who = useWho();
  return (
    <>
      <WhoLine what="lists" />
      <h1>Shopping <em>lists</em></h1>
      <button className="btn" onClick={() => { const n = prompt("Name your list", "Groceries"); if (n) go("lists/" + actions.createList(n)); }}>＋ New list</button>
      <div className="stack special">
      <a className="row card weeklycard" href={`#/lists/${staplesId()}`} onClick={() => actions.ensureStaples()}>
        <b>Weekly</b>
        <span className="muted">{weekly?.items.length ? `${weekly.items.length} things you buy every week · ${weekly.items.filter((i) => !i.done).length} to get this week` : "The things you buy every week, like eggs and milk"}</span>
      </a>
      <a className="row card pantrycard" href="#/pantry"><b>Pantry</b><span className="muted">{pantryN ? `${pantryN} items you always have` : "Set up what you always have at home"}</span></a>
      </div>
      {!lists.length && <p className="muted">Make a list from any recipe's "Add to list" button, or tick several recipes on the Recipes page to build a meal plan.</p>}
      <div className="stack">
        {lists.map((l) => (
          <a key={l.id} className="row card" href={`#/lists/${l.id}`}>
            <b>{l.name}</b><span className="muted">{l.shared && (ownerOf(l) === who ? "Shared with everyone · " : `Shared by ${ownerOf(l)} · `)}Added {fmt(l.createdAt)} · {l.meals.length} meals · {l.items.filter((i) => !i.done).length} to get</span>
          </a>
        ))}
      </div>
    </>
  );
}

export function ListView({ id }: { id: string }) {
  const { lists, recipes } = useStore();
  const who = useWho();
  const l = lists.find((x) => x.id === id);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [byAisle, setByAisle] = useState(() => localStorage.getItem("kk.aisle") !== "0");
  const [editing, setEditing] = useState<string | null>(null);
  const [notes, setNotes] = useState(false);
  const staples = !!l && isStaples(l);
  const weeklyN = lists.find(isStaples)?.items.length || 0;
  useEffect(() => { if (id === staplesId()) actions.ensureStaples(); actions.freshWeek(id); }, [id]);
  if (!l) return <p className="muted">List not found. <a href="#/lists">Back</a></p>;
  const edit = (fn: Parameters<typeof actions.updateList>[1]) => actions.updateList(l.id, fn);
  const meals = l.meals.map((m) => recipes.find((r) => r.id === m)).filter(Boolean);
  const todo = l.items.filter((i) => !i.done), done = l.items.filter((i) => i.done);
  const copy = () => navigator.clipboard.writeText(`${l.name} (added ${fmt(l.createdAt)})\n\n` + (byAisle ? groups.map((g) => g.a.toUpperCase() + "\n" + g.items.map((i) => "☐ " + i.text).join("\n")).join("\n\n") : todo.map((i) => "☐ " + i.text).join("\n"))).then(() => { setMsg("Copied"); setTimeout(() => setMsg(""), 1800); });

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2000); };
  // Shortens items to just the food and amount, then combines duplicates.
  const cleanUp = () => {
    const after = tidyList(l.items, uid);
    const changed = after.length !== l.items.length || after.some((a, n) => a.text !== l.items[n]?.text);
    if (!changed) return flash("Already tidy");
    actions.tidyList(l.id); flash("Cleaned up");
  };
  const saveText = (itemId: string, t: string) => {
    setEditing(null);
    const v = t.trim();
    edit((x) => ({ ...x, items: v ? x.items.map((y) => (y.id === itemId ? { ...y, text: v } : y)) : x.items.filter((y) => y.id !== itemId) }));
  };
  const toggleAisle = () => { localStorage.setItem("kk.aisle", byAisle ? "0" : "1"); setByAisle(!byAisle); };
  const groups = AISLES.map((a) => ({ a, items: todo.filter((i) => aisleOf(splitLine(i.text).item) === a) })).filter((g) => g.items.length);

  const row = (i: typeof l.items[number]) => (
    <li key={i.id} className={i.done ? "done" : ""}>
      <input type="checkbox" aria-label={i.done ? "Uncheck" : "Check off"} checked={i.done} onChange={() => edit((x) => ({ ...x, items: x.items.map((y) => (y.id === i.id ? { ...y, done: !y.done } : y)) }))} />
      {editing === i.id ? (
        <form className="itemedit" onSubmit={(e) => { e.preventDefault(); saveText(i.id, (e.currentTarget.elements[0] as HTMLInputElement).value); }}>
          <input autoFocus enterKeyHint="done" defaultValue={i.text} aria-label="Edit item" onBlur={(e) => saveText(i.id, e.target.value)} />
        </form>
      ) : (
        <button className="itemtext" onClick={() => setEditing(i.id)} aria-label={`Edit ${i.text}`}>
          <span>{i.text}</span>
          {i.from && <small>{i.from}</small>}
        </button>
      )}
      <button className="x" aria-label="Remove" onClick={() => edit((x) => ({ ...x, items: x.items.filter((y) => y.id !== i.id) }))}>✕</button>
    </li>
  );

  return (
    <>
      <a href="#/lists" className="back">‹ Lists</a>
      <div className="listhead">
        <h1>{l.name}</h1>
        <button className={"notebtn" + (l.notes?.trim() ? " has" : "")} aria-label="Notes" onClick={() => setNotes(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h9l3.5 3.5v13.5H6z" /><path d="M15 3.5V7h3.5M9 11h6M9 14.5h6M9 18h3.5" /></svg>
        </button>
      </div>
      {staples
        ? <p className="muted">The things you buy every week. They stay on this list, and the checkmarks clear each Sunday for the new week.</p>
        : <p className="muted">Added {fmt(l.createdAt)}{l.shared && (ownerOf(l) === who ? " · Shared with everyone" : ` · Shared by ${ownerOf(l)}`)}</p>}
      {meals.length > 0 && (
        <div className="chips">{meals.map((r) => <a key={r!.id} className="tag wrap" href={`#/recipe/${r!.id}`}>{cleanTitle(r!)}</a>)}</div>
      )}
      {l.notes?.trim() && <button className="notepreview" onClick={() => setNotes(true)}>{l.notes}</button>}
      {notes && (
        <div className="sheet" onClick={() => setNotes(false)}>
          <div className="sheet-in notepad" onClick={(e) => e.stopPropagation()}>
            <h3>Notes</h3>
            <textarea autoFocus placeholder="Anything to remember for this list: store, coupons, who's bringing what…" defaultValue={l.notes || ""} onChange={(e) => { const v = e.target.value; edit((x) => ({ ...x, notes: v })); }} />
            <button className="btn small" onClick={() => setNotes(false)}>Done</button>
          </div>
        </div>
      )}
      <form className="addrow" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { edit((x) => ({ ...x, items: [...x.items, { id: uid(), text: text.trim(), done: false }] })); setText(""); } }}>
        <input placeholder={staples ? "Add something you buy every week, like eggs" : "Add an item"} value={text} onChange={(e) => setText(e.target.value)} /><button className="btn small">Add</button>
      </form>
      <div className="bar">
        <button className="pill" onClick={copy}>Copy list</button>
        {!staples && weeklyN > 0 && <button className="pill" onClick={() => { const n = actions.addStaplesTo(l.id); flash(`Added ${n} weekly item${n === 1 ? "" : "s"}`); }}>🔁 Add weekly items</button>}
        {done.length > 0 && (staples
          ? <button className="pill" onClick={() => edit((x) => ({ ...x, items: x.items.map((i) => ({ ...i, done: false })) }))}>Uncheck all</button>
          : <button className="pill" onClick={() => edit((x) => ({ ...x, items: x.items.filter((i) => !i.done) }))}>Clear checked</button>)}
        <button className="pill" onClick={cleanUp}>Clean up</button>
        <button className={byAisle ? "pill on" : "pill"} onClick={toggleAisle}>By aisle</button>
        <button className="pill" onClick={() => { const n = prompt("Rename list", l.name); if (n) edit((x) => ({ ...x, name: n })); }}>Rename</button>
        {ownerOf(l) === who && <button className={l.shared ? "pill on" : "pill"} onClick={() => { edit((x) => ({ ...x, shared: !x.shared })); flash(l.shared ? "Only you can see this list now" : "Everyone can see and add to this list"); }}>{l.shared ? "Shared" : "Share with everyone"}</button>}
      </div>
      {msg && <p className="toast">{msg}</p>}
      {byAisle
        ? groups.map((g) => <div key={g.a}><h4>{g.a}</h4><ul className="items">{g.items.map(row)}</ul></div>)
        : <ul className="items">{todo.map(row)}</ul>}
      {done.length > 0 && <><h4>Checked off</h4><ul className="items">{done.map(row)}</ul></>}
      {ownerOf(l) === who && !staples && <button className="link danger" onClick={() => { if (confirm("Delete this list?")) { actions.deleteList(l.id); go("lists"); } }}>Delete list</button>}
    </>
  );
}
