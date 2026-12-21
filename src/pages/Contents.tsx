import { useStore } from "../store";
import { COURSE_NAMES } from "../taxonomy";
import { useNumbers } from "../look";
import { cleanTitle } from "../byline";
import { go } from "../router";
import type { Recipe } from "../types";

/** A cookbook-style table of contents: each course, then its recipes by category. */
export function Contents() {
  const { recipes } = useStore();
  const nums = useNumbers(recipes);
  const courses = COURSE_NAMES.map((c) => [c, recipes.filter((r) => r.course === c)] as const).filter(([, l]) => l.length);
  const orphans = recipes.filter((r) => !COURSE_NAMES.includes(r.course));
  if (orphans.length) courses.push(["Other recipes", orphans] as const);

  const openCourse = (c: string) => { sessionStorage.setItem("kk.course", c); go(""); };
  const byCategory = (list: readonly Recipe[]) => {
    const m = new Map<string, Recipe[]>();
    [...list].sort((a, b) => cleanTitle(a).localeCompare(cleanTitle(b))).forEach((r) => {
      const k = r.category || "";
      m.set(k, [...(m.get(k) || []), r]);
    });
    // Named categories A to Z, uncategorized last.
    return [...m.entries()].sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)));
  };

  return (
    <article className="contents">
      <a href="#/" className="back">‹ Recipes</a>
      <p className="kicker">Contents · {recipes.length} recipes</p>
      <h1>What's <em>inside</em></h1>
      <ol className="toc">
        {courses.map(([course, list], n) => {
          const groups = byCategory(list);
          return (
            <li key={course}>
              <button className="tochead" onClick={() => COURSE_NAMES.includes(course) && openCourse(course)}>
                <span className="tocno">{String(n + 1).padStart(2, "0")}</span>
                <span className="tocname">{course}</span>
                <span className="toccount">{list.length}</span>
              </button>
              <div className="tocgroups">
              {groups.map(([cat, rs]) => (
                <div key={cat || "-"} className="tocgroup">
                  {groups.length > 1 && <h4>{cat || "More"}</h4>}
                  <ul>
                    {rs.map((r) => (
                      <li key={r.id}>
                        <a href={`#/recipe/${r.id}`}><span>{cleanTitle(r)}</span><i /><small>{nums.get(r.id)}</small></a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
