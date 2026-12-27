import { useState } from "react";
import { actions, useStore } from "../store";
import { addDays, fmt, fmtShort, fromIso, iso, MEALS, weekStart } from "../dates";
import { go } from "../router";
import { localSuggest, type Suggestion } from "../foodtypes";
import { getPasscode } from "../importApi";
import { cleanTitle } from "../byline";
import type { Recipe } from "../types";
import { ListPicker } from "../ListPicker";
import { WhoLine } from "../Who";

export function Plan() {
  const { recipes, plan } = useStore();
  const [start, setStart] = useState(() => weekStart(new Date()));
  const [open, setOpen] = useState<string | null>(null);
  const [meal, setMeal] = useState("Dinner");
  const [q, setQ] = useState("");
  const [picking, setPicking] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const today = iso(new Date());
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const weekEntries = plan.filter((p) => days.some((d) => iso(d) === p.date) && byId.has(p.recipeId)); // recipes only, for the grocery list
  const close = () => { setOpen(null); setQ(""); };
  const addText = () => {
    const t = q.trim();
    if (!t || !open) return;
    const exact = recipes.find((r) => cleanTitle(r).toLowerCase() === t.toLowerCase() || r.title.toLowerCase() === t.toLowerCase());
    if (exact) actions.addToPlan(exact.id, open, meal);
    else actions.addToPlan("", open, meal, t);
    close();
  };
  const label = `${fmtShort(days[0])} to ${fmtShort(days[6])}`;

  const matches = (r: Recipe) => {
    const n = q.trim().toLowerCase();
    return !n || [r.title, r.course, r.category, ...r.tags, ...r.ingredients.map((i) => i.item)].join(" ").toLowerCase().includes(n);
  };

  const addWeekTo = (id: string) => {
    [...new Set(weekEntries.map((p) => p.recipeId))].forEach((r) => actions.addRecipeToList(id, r));
    setPicking(false); go("lists/" + id);
  };

  return (
    <>
      <WhoLine what="plan" />
      <h1>Meal <em>plan</em></h1>
      <Suggest days={days} />

      <div className="weeknav">
        <button className="pill" onClick={() => setStart(addDays(start, -7))}>‹ Prev</button>
        <b>{label}</b>
        <button className="pill" onClick={() => setStart(addDays(start, 7))}>Next ›</button>
        <button className="link" onClick={() => setStart(weekStart(new Date()))}>This week</button>
      </div>

      <div className="week">
        {days.map((d) => {
          const key = iso(d);
          const entries = plan.filter((p) => p.date === key && (byId.has(p.recipeId) || p.text)).sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal) || a.createdAt - b.createdAt);
          return (
            <section key={key} className={"day" + (key === today ? " today" : "")}>
              <h3>{fmt(d)}{key === today && <em> Today</em>}</h3>
              {entries.map((e) => (
                <div className="meal" key={e.id}>
                  <span className="badge">{e.meal}</span>
                  {byId.has(e.recipeId)
                    ? <a href={`#/recipe/${e.recipeId}`}>{cleanTitle(byId.get(e.recipeId)!)}</a>
                    : <span className="mealtext">{e.text}</span>}
                  <button className="x" aria-label="Remove" onClick={() => actions.removeFromPlan(e.id)}>✕</button>
                </div>
              ))}
              {!entries.length && <p className="muted small">Nothing planned</p>}
              <button className="link" onClick={() => { setOpen(key); setQ(""); }}>＋ Add a meal</button>
            </section>
          );
        })}
      </div>

      {open && (
        <div className="sheet" onClick={close}>
          <div className="sheet-in" onClick={(e) => e.stopPropagation()}>
            <h3>Add to {fmt(fromIso(open))}</h3>
            <form className="addrow" onSubmit={(e) => { e.preventDefault(); addText(); }}>
              <select value={meal} onChange={(e) => setMeal(e.target.value)}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select>
              <input autoFocus enterKeyHint="done" placeholder="Search recipes or type anything" value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
            <div className="sheet-list">
              {q.trim() && (
                <button className="row strong" onClick={addText}>
                  <span>＋ Add “{q.trim()}”</span><span className="muted">Just text</span>
                </button>
              )}
              {!q.trim() && (
                <div className="quickmeals">
                  {["Leftovers", "Eat out", "Takeout", "No dinner"].map((t) => <button key={t} className="tag" onClick={() => { actions.addToPlan("", open, meal, t); close(); }}>{t}</button>)}
                </div>
              )}
              {recipes.filter(matches).slice(0, 30).map((r) => (
                <button key={r.id} className="row" onClick={() => { actions.addToPlan(r.id, open, meal); close(); }}>
                  <span>{cleanTitle(r)}</span><span className="muted">{r.category || r.course}</span>
                </button>
              ))}
              {q.trim() && !recipes.filter(matches).length && <p className="muted small">No recipe called that. Tap the line above or press Done to add it as written.</p>}
            </div>
            <button className="link" onClick={close}>Cancel</button>
          </div>
        </div>
      )}

      <div className="actions">
        <button className="btn" disabled={!weekEntries.length} onClick={() => setPicking(true)}>Add this week to a grocery list</button>
        {!weekEntries.length && <span className="muted small">Plan a meal first.</span>}
      </div>
      {picking && <ListPicker title="Add this week's meals to…" newName={`Groceries ${label}`} onClose={() => setPicking(false)} onPick={addWeekTo} />}
    </>
  );
}

function Suggest({ days }: { days: Date[] }) {
  const { recipes } = useStore();
  const [have, setHave] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [res, setRes] = useState<Suggestion[] | null>(null);
  const [day, setDay] = useState<Record<string, string>>({});
  const todayIso = iso(new Date());
  const defDay = days.some((d) => iso(d) === todayIso) ? todayIso : iso(days[0]);
  const byId = new Map(recipes.map((r) => [r.id, r]));

  const run = async () => {
    setBusy(true); setNote(""); setRes(null);
    try {
      const r = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-passcode": getPasscode() },
        body: JSON.stringify({
          have,
          recipes: recipes.map((x) => ({ id: x.id, title: x.title, course: x.course, category: x.category, ingredients: x.ingredients.map((i) => i.item).join(", ").slice(0, 400) })),
        }),
      });
      if (!r.ok) throw new Error(String(r.status));
      const picks = ((await r.json()).picks as Suggestion[]).filter((p) => byId.has(p.id));
      setRes(picks.map((p) => ({ ...p, missing: p.missing || [] })));
    } catch {
      setNote("The smart suggestions aren't reachable right now, so these are matched by ingredient name instead.");
      setRes(localSuggest(have, recipes));
    } finally { setBusy(false); }
  };

  return (
    <div className="panel suggest">
      <label>What do you have this week?
        <textarea rows={2} placeholder="e.g. chicken thighs, a bag of potatoes, spinach, ricotta, rice" value={have} onChange={(e) => setHave(e.target.value)} />
      </label>
      <button className="btn small" disabled={busy || have.trim().length < 3 || !recipes.length} onClick={run}>{busy ? "Thinking…" : "Suggest recipes"}</button>
      {note && <p className="muted small">{note}</p>}
      {res && !res.length && <p className="muted">Nothing in your recipes matched that. Try different words.</p>}
      {res?.map((s) => {
        const r = byId.get(s.id)!;
        return (
          <div className="sug" key={s.id}>
            <a href={`#/recipe/${r.id}`}><b>{cleanTitle(r)}</b></a>
            <p className="small">{s.reason}</p>
            {s.missing.length > 0 && <p className="muted small">You'd also need: {s.missing.join(", ")}</p>}
            <div className="addrow">
              <select value={day[s.id] || defDay} onChange={(e) => setDay({ ...day, [s.id]: e.target.value })}>
                {days.map((d) => <option key={iso(d)} value={iso(d)}>{fmt(d)}</option>)}
              </select>
              <button className="btn small" onClick={() => { actions.addToPlan(s.id, day[s.id] || defDay, "Dinner"); setDay({ ...day, [s.id]: "" }); }}>Add to plan</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
