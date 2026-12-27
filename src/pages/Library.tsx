import { useMemo, useState } from "react";
import { useStore, actions } from "../store";
import { COURSES, COURSE_NAMES, TAG_GROUPS } from "../taxonomy";
import { fmtMin, totalMin } from "../util";
import { go } from "../router";
import { iso } from "../dates";
import { Tile, useNumbers } from "../look";
import { FOOD_TYPES, foodTypes } from "../foodtypes";
import { cleanTitle } from "../byline";
import { ListPicker } from "../ListPicker";

export function Library() {
  const { recipes, plan } = useStore();
  const todayIso = iso(new Date());
  const today = plan.filter((p) => p.date === todayIso).map((p) => ({ p, r: recipes.find((x) => x.id === p.recipeId) })).filter((x) => x.r || x.p.text);
  const [q, setQ] = useState("");
  const [course, setCourse] = useState(() => {
    const c = sessionStorage.getItem("kk.course") || "";
    sessionStorage.removeItem("kk.course");
    return c;
  });
  const [cat, setCat] = useState("");
  const [tags, setTags] = useState<string[]>(() => {
    const t = sessionStorage.getItem("kk.tag");
    sessionStorage.removeItem("kk.tag");
    return t ? [t] : [];
  });
  const [types, setTypes] = useState<string[]>([]);
  const [fav, setFav] = useState(false);
  const [quick, setQuick] = useState(false);
  const [sort, setSort] = useState<"new" | "az">("new");
  const [picking, setPicking] = useState(false);
  const [cols, setColsState] = useState(() => Number(localStorage.getItem("kk.cols")) || 2);
  const setCols = (n: number) => { localStorage.setItem("kk.cols", String(n)); setColsState(n); };
  const [showTags, setShowTags] = useState(tags.length > 0);
  const [picked, setPicked] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const nums = useNumbers(recipes);
  const pick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const stopSelecting = () => { setSelecting(false); setPicked([]); };

  const toggle = (t: string) => setTags((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]));

  const base = useMemo(() => {
    const n = q.trim().toLowerCase();
    return recipes.filter((r) => {
      if (fav && !r.favorite) return false;
      if (quick && !(totalMin(r) > 0 && totalMin(r) <= 30)) return false;
      if (tags.some((t) => !r.tags.includes(t))) return false;
      if (types.some((t) => !foodTypes(r).includes(t))) return false;
      if (n) {
        const hay = [r.title, r.by, r.description, r.course, r.category, ...r.tags, ...r.ingredients.map((i) => i.item)].join(" ").toLowerCase();
        if (!n.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }, [recipes, q, tags, types, fav, quick]);

  const shown = base
    .filter((r) => (!course || r.course === course) && (!cat || r.category === cat))
    .sort((a, b) => (sort === "az" ? a.title.localeCompare(b.title) : b.createdAt - a.createdAt));

  const courseCount = (c: string) => base.filter((r) => r.course === c).length;
  const catCount = (c: string) => base.filter((r) => r.course === course && r.category === c).length;

  // Tag facets: suggested groups first, then any custom tags in use.
  const counts = new Map<string, number>();
  base.filter((r) => (!course || r.course === course) && (!cat || r.category === cat)).forEach((r) => r.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
  const grouped = Object.entries(TAG_GROUPS).map(([g, list]) => [g, list.filter((t) => counts.has(t) || tags.includes(t))] as const);
  const known = new Set(Object.values(TAG_GROUPS).flat());
  const other = [...counts.keys()].filter((t) => !known.has(t)).sort();
  const filtering = !!(q || course || cat || tags.length || types.length || fav || quick);
  const clear = () => { setQ(""); setCourse(""); setCat(""); setTags([]); setTypes([]); setFav(false); setQuick(false); };
  const inScope = base.filter((r) => (!course || r.course === course) && (!cat || r.category === cat));
  const typeCount = (t: string) => inScope.filter((r) => foodTypes(r).includes(t)).length;

  if (!recipes.length) {
    return (
      <div className="empty">
        <h1>Welcome to Keri's <em>Kitchen</em></h1>
        <p>No recipes yet. Add the first one from a link, a photo, a screenshot, or by typing it in.</p>
        <a className="btn" href="#/import">Add a recipe</a>
      </div>
    );
  }

  return (
    <>
      <header className="masthead">
        <div className="mastrow">
          <p className="kicker">The family recipe book</p>
          <a className="toclink" href="#/contents">Contents</a>
        </div>
        <h1>Keri's <em>Kitchen</em></h1>
      </header>
      {today.length > 0 && (
        <div className="today">
          <h4>Planned for today</h4>
          {today.map(({ p, r }) => (
            <div key={p.id} className="todayrow"><span className="badge">{p.meal}</span>{r ? <><a href={`#/recipe/${r.id}`}>{cleanTitle(r)}</a><a className="btn small" href={`#/cook/${r.id}`}>Cook</a></> : <span className="mealtext">{p.text}</span>}</div>
          ))}
        </div>
      )}
      <input className="search" type="search" placeholder="Search recipes, ingredients, tags…" value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="chips scroll">
        <button className={!course ? "chip on" : "chip"} onClick={() => { setCourse(""); setCat(""); }}>All <span>{base.length}</span></button>
        {COURSE_NAMES.filter((c) => courseCount(c) || c === course).map((c) => (
          <button key={c} className={course === c ? "chip on" : "chip"} onClick={() => { setCourse(c); setCat(""); }}>{c} <span>{courseCount(c)}</span></button>
        ))}
      </div>

      {course && COURSES[course].length > 0 && (
        <div className="chips sub scroll">
          {COURSES[course].filter((c) => catCount(c) || c === cat).map((c) => (
            <button key={c} className={cat === c ? "chip on" : "chip"} onClick={() => setCat(cat === c ? "" : c)}>{c} <span>{catCount(c)}</span></button>
          ))}
        </div>
      )}

      <div className="chips types scroll">
        <span className="lbl">Food</span>
        {FOOD_TYPES.filter((t) => typeCount(t) || types.includes(t)).map((t) => (
          <button key={t} className={types.includes(t) ? "tag on" : "tag"} onClick={() => setTypes((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]))}>{t} <span>{typeCount(t)}</span></button>
        ))}
      </div>

      <div className="bar">
        <button className={fav ? "pill on" : "pill"} onClick={() => setFav(!fav)}>♥ Favorites</button>
        <button className={quick ? "pill on" : "pill"} onClick={() => setQuick(!quick)}>⏱ Under 30 min</button>
        <button className={showTags || tags.length ? "pill on" : "pill"} onClick={() => setShowTags(!showTags)}>Tags{tags.length ? ` (${tags.length})` : ""}</button>
        <button className={selecting ? "pill on" : "pill"} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>{selecting ? "Done selecting" : "Select"}</button>
        <select value={sort} onChange={(e) => setSort(e.target.value as "new" | "az")}>
          <option value="new">Newest</option><option value="az">A to Z</option>
        </select>
        {filtering && <button className="link" onClick={clear}>Clear</button>}
      </div>

      {showTags && (
        <div className="facets">
          {grouped.filter(([, l]) => l.length).map(([g, list]) => (
            <div key={g}><h4>{g}</h4>
              <div className="chips">{list.map((t) => <button key={t} className={tags.includes(t) ? "tag on" : "tag"} onClick={() => toggle(t)}>{t} <span>{counts.get(t) || 0}</span></button>)}</div>
            </div>
          ))}
          {other.length > 0 && <div><h4>More</h4><div className="chips">{other.map((t) => <button key={t} className={tags.includes(t) ? "tag on" : "tag"} onClick={() => toggle(t)}>{t} <span>{counts.get(t)}</span></button>)}</div></div>}
        </div>
      )}

      {selecting && (
        <div className="sticky">
          <span>{picked.length ? `${picked.length} selected` : "Tap recipes to add to a list or merge them"}</span>
          {picked.length >= 2 && <button className="btn small ghost" onClick={() => {
            const rs = picked.map((id) => recipes.find((r) => r.id === id)!).filter(Boolean);
            const name = prompt(`Merge these ${rs.length} into one recipe? Their ingredients and steps will be combined.\n\nName for the recipe:`, rs[0].title);
            if (name === null) return;
            const id = actions.mergeRecipes(picked, name);
            stopSelecting(); go("recipe/" + id);
          }}>Merge</button>}
          <button className="btn small" disabled={!picked.length} onClick={() => setPicking(true)}>Add to list</button>
          <button className="link" onClick={stopSelecting}>Cancel</button>
        </div>
      )}

      {picking && <ListPicker
        title={`Add ${picked.length} recipe${picked.length === 1 ? "" : "s"} to…`}
        newName={"Meal plan " + new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        onClose={() => setPicking(false)}
        onPick={(id) => { picked.forEach((r) => actions.addRecipeToList(id, r)); setPicking(false); stopSelecting(); go("lists/" + id); }}
      />}

      <div className="countrow">
        <p className="count">{shown.length} recipe{shown.length === 1 ? "" : "s"}</p>
        <div className="viewpick" role="radiogroup" aria-label="Recipes per row">
          <span>View</span>
          {[2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={cols === n} aria-label={`${n} per row`} className={cols === n ? "on" : ""} onClick={() => setCols(n)}>{n}</button>)}
        </div>
      </div>
      <div className={`grid cols-${cols}`}>
        {shown.map((r) => (
          <article key={r.id} className={"card" + (selecting ? " selecting" : "") + (picked.includes(r.id) ? " picked" : "")}>
            <a href={`#/recipe/${r.id}`} onClick={(e) => { if (selecting) { e.preventDefault(); pick(r.id); } }}>
              <Tile r={r} num={nums.get(r.id)} />
              <h3>{cleanTitle(r)}</h3>
              <p className="meta">{[r.category || r.course, totalMin(r) ? fmtMin(totalMin(r)) : ""].filter(Boolean).join(" · ")}</p>
            </a>
            {selecting
              ? <span className="selmark" aria-hidden="true">{picked.includes(r.id) ? "✓" : ""}</span>
              : <button className={r.favorite ? "heart on" : "heart"} aria-label={r.favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => actions.updateRecipe(r.id, { favorite: !r.favorite })}>♥</button>}
          </article>
        ))}
      </div>
      {!shown.length && <p className="muted">Nothing matches. Try clearing a filter.</p>}
    </>
  );
}
