import { useState } from "react";
import { actions, uid, useStore } from "../store";
import { go } from "../router";
import { fmt } from "../dates";
import { isPantry, ownerOf, useWho } from "../store";
import { WhoLine } from "../Who";
import { AISLES, aisleOf, splitLine, combineList } from "../ingredients";

export function Lists() {
  const all = useStore().lists;
  const lists = all.filter((l) => !isPantry(l));
  const pantryN = all.find(isPantry)?.items.length || 0;
  const who = useWho();
  return (
    <>
      <WhoLine what="lists" />
      <h1>Shopping <em>lists</em></h1>
      <button className="btn" onClick={() => { const n = prompt("Name your list", "Groceries"); if (n) go("lists/" + actions.createList(n)); }}>＋ New list</button>
      <a className="row card pantrycard" href="#/pantry"><b>🧂 Pantry</b><span className="muted">{pantryN ? `${pantryN} items you always have` : "Set up what you always have at home"}</span></a>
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
  if (!l) return <p className="muted">List not found. <a href="#/lists">Back</a></p>;
  const edit = (fn: Parameters<typeof actions.updateList>[1]) => actions.updateList(l.id, fn);
  const meals = l.meals.map((m) => recipes.find((r) => r.id === m)).filter(Boolean);
  const todo = l.items.filter((i) => !i.done), done = l.items.filter((i) => i.done);
  const copy = () => navigator.clipboard.writeText(`${l.name} (added ${fmt(l.createdAt)})\n\n` + (byAisle ? groups.map((g) => g.a.toUpperCase() + "\n" + g.items.map((i) => "☐ " + i.text).join("\n")).join("\n\n") : todo.map((i) => "☐ " + i.text).join("\n"))).then(() => { setMsg("Copied"); setTimeout(() => setMsg(""), 1800); });

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2000); };
  const combine = () => {
    const after = combineList(l.items, uid).length;
    const n = l.items.length - after;
    if (n <= 0) return flash("Nothing to combine");
    actions.combineDuplicates(l.id); flash(`Combined ${n} duplicate${n === 1 ? "" : "s"}`);
  };
  const toggleAisle = () => { localStorage.setItem("kk.aisle", byAisle ? "0" : "1"); setByAisle(!byAisle); };
  const groups = AISLES.map((a) => ({ a, items: todo.filter((i) => aisleOf(splitLine(i.text).item) === a) })).filter((g) => g.items.length);

  const row = (i: typeof l.items[number]) => (
    <li key={i.id} className={i.done ? "done" : ""}>
      <label><input type="checkbox" checked={i.done} onChange={() => edit((x) => ({ ...x, items: x.items.map((y) => (y.id === i.id ? { ...y, done: !y.done } : y)) }))} /> {i.text}{i.from && <small> · {i.from}</small>}</label>
      <button className="x" aria-label="Remove" onClick={() => edit((x) => ({ ...x, items: x.items.filter((y) => y.id !== i.id) }))}>✕</button>
    </li>
  );

  return (
    <>
      <a href="#/lists" className="back">‹ Lists</a>
      <h1>{l.name}</h1>
      <p className="muted">Added {fmt(l.createdAt)}{l.shared && (ownerOf(l) === who ? " · Shared with everyone" : ` · Shared by ${ownerOf(l)}`)}</p>
      {meals.length > 0 && (
        <div className="chips">{meals.map((r) => <a key={r!.id} className="tag" href={`#/recipe/${r!.id}`}>{r!.title}</a>)}</div>
      )}
      <form className="addrow" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { edit((x) => ({ ...x, items: [...x.items, { id: uid(), text: text.trim(), done: false }] })); setText(""); } }}>
        <input placeholder="Add an item" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn small">Add</button>
      </form>
      <div className="bar">
        <button className="pill" onClick={copy}>Copy list</button>
        {done.length > 0 && <button className="pill" onClick={() => edit((x) => ({ ...x, items: x.items.filter((i) => !i.done) }))}>Clear checked</button>}
        <button className="pill" onClick={combine}>Combine duplicates</button>
        <button className={byAisle ? "pill on" : "pill"} onClick={toggleAisle}>By aisle</button>
        <button className="pill" onClick={() => { const n = prompt("Rename list", l.name); if (n) edit((x) => ({ ...x, name: n })); }}>Rename</button>
        {ownerOf(l) === who && <button className={l.shared ? "pill on" : "pill"} onClick={() => { edit((x) => ({ ...x, shared: !x.shared })); flash(l.shared ? "Only you can see this list now" : "Everyone can see and add to this list"); }}>{l.shared ? "Shared" : "Share with everyone"}</button>}
      </div>
      {msg && <p className="toast">{msg}</p>}
      {byAisle
        ? groups.map((g) => <div key={g.a}><h4>{g.a}</h4><ul className="items">{g.items.map(row)}</ul></div>)
        : <ul className="items">{todo.map(row)}</ul>}
      {done.length > 0 && <><h4>Checked off</h4><ul className="items">{done.map(row)}</ul></>}
      {ownerOf(l) === who && <button className="link danger" onClick={() => { if (confirm("Delete this list?")) { actions.deleteList(l.id); go("lists"); } }}>Delete list</button>}
    </>
  );
}
