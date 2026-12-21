import { Fragment, useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { go } from "../router";
import { cleanTitle } from "../byline";
import { scaleAmount, ingredientsInStep } from "../ingredients";

interface Timer { id: number; label: string; end: number; fired: boolean }

/** Find "20 minutes", "1 hour", "10-12 min" in a step. Uses the longer end of a range. */
function findTimes(step: string): { label: string; secs: number }[] {
  const out: { label: string; secs: number }[] = [];
  const re = /(\d+(?:\.\d+)?)(?:\s*(?:-|to|–)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(step))) {
    const n = parseFloat(m[2] || m[1]);
    const hr = /^h/i.test(m[3]);
    out.push({ label: m[0], secs: Math.round(n * (hr ? 3600 : 60)) });
  }
  return out;
}

/** Bold the temperatures and times so they are easy to spot with messy hands. */
function emphasize(step: string) {
  const parts = step.split(/(\d+\s?°\s?[FC]?|\d+\s?degrees|\d+(?:\.\d+)?(?:\s*(?:-|to|–)\s*\d+)?\s*(?:hours?|hrs?|minutes?|mins?)\b)/gi);
  return parts.map((p, i) => (i % 2 ? <b key={i}>{p}</b> : <Fragment key={i}>{p}</Fragment>));
}

const fmtClock = (s: number) => {
  s = Math.max(0, s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0");
};

export function Cook({ id, scale }: { id?: string; scale?: string }) {
  const { recipes } = useStore();
  const r = recipes.find((x) => x.id === id);
  const f = Math.max(0.25, parseFloat(scale || "1") || 1);
  const key = "kk.cook." + id;
  const [page, setPage] = useState(() => Math.max(0, parseInt(sessionStorage.getItem(key) || "0", 10) || 0));
  const [sheet, setSheet] = useState(false);
  const [multi, setMulti] = useState(() => localStorage.getItem("kk.cook.multi") === "1");
  const [have, setHave] = useState<Set<number>>(new Set());
  const [timers, setTimers] = useState<Timer[]>([]);
  const [, tick] = useState(0);
  const [wake, setWake] = useState<"on" | "off" | "none">("off");
  const lock = useRef<any>(null);
  const audio = useRef<AudioContext | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const steps = r?.steps || [];
  const last = steps.length; // page 0 = gather ingredients, 1..n = steps
  const clamp = (n: number) => Math.min(last, Math.max(0, n));
  const goto = (n: number) => { const p = clamp(n); setPage(p); sessionStorage.setItem(key, String(p)); window.scrollTo(0, 0); };

  // Keep the screen awake while cooking, and take the lock back after switching apps.
  useEffect(() => {
    const nav: any = navigator;
    if (!nav.wakeLock) { setWake("none"); return; }
    let alive = true;
    const ask = () => nav.wakeLock.request("screen").then((l: any) => {
      if (!alive) { l.release(); return; }
      lock.current = l; setWake("on");
      l.addEventListener?.("release", () => setWake("off"));
    }).catch(() => setWake("off"));
    ask();
    const vis = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; document.removeEventListener("visibilitychange", vis); lock.current?.release?.(); };
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      tick((n) => n + 1);
      setTimers((ts) => ts.map((x) => {
        if (!x.fired && Date.now() >= x.end) { alarm(); return { ...x, fired: true }; }
        return x;
      }));
    }, 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") goto(page + 1); if (e.key === "ArrowLeft") goto(page - 1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const alarm = () => {
    navigator.vibrate?.([300, 150, 300, 150, 300]);
    const ctx = audio.current;
    if (!ctx) return;
    [0, 0.5, 1.0].forEach((d) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.35);
      o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.4);
    });
  };
  const startTimer = (label: string, secs: number) => {
    // Browsers only allow sound after a tap, so the audio is set up here.
    try { audio.current = audio.current || new (window.AudioContext || (window as any).webkitAudioContext)(); audio.current.resume(); } catch { /* no sound */ }
    setTimers((ts) => [...ts, { id: Date.now(), label, end: Date.now() + secs * 1000, fired: false }]);
  };

  if (!r) return <p className="muted">Recipe not found. <a href="#/">Back to recipes</a></p>;
  const done = page === last && last > 0;
  const dueNow = timers.filter((t) => t.fired);

  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current; touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) goto(page + (dx < 0 ? 1 : -1));
  };

  const toggleMulti = () => { localStorage.setItem("kk.cook.multi", multi ? "0" : "1"); setMulti(!multi); };

  // One step, with the amounts of whatever it mentions and any timers it needs.
  const stepBlock = (n: number, current: boolean) => {
    const text = steps[n - 1];
    const used = ingredientsInStep(text, r.ingredients);
    const times = findTimes(text);
    return (
      <div key={n} className={current ? "cook-s cur" : "cook-s next"}>
        {multi && <span className="cook-n">Step {n}</span>}
        <p className="cook-step">{emphasize(text)}</p>
        {used.length > 0 && (
          <ul className="cook-use">
            {used.map((i) => <li key={i}><b>{scaleAmount(r.ingredients[i].amount, f) || "•"}</b> {r.ingredients[i].item}</li>)}
          </ul>
        )}
        {times.length > 0 && (
          <div className="cook-times">
            {times.map((t, k) => <button key={k} className="btn ghost" onClick={() => startTimer(t.label, t.secs)}>⏱ Start {t.label} timer</button>)}
          </div>
        )}
      </div>
    );
  };

  const ingredientList = (
    <ul className="cook-ings">
      {r.ingredients.map((i, n) => (
        <li key={n} className={have.has(n) ? "done" : ""} onClick={() => setHave((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; })}>
          <b>{scaleAmount(i.amount, f)}</b> {i.item}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="cook" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="cook-top">
        <button className="cook-x" onClick={() => go("recipe/" + r.id)} aria-label="Exit cooking mode">✕</button>
        <div className="cook-title">
          <b>{cleanTitle(r)}</b>
          <span>{page === 0 ? "Get ready" : `Step ${page} of ${last}`}{f !== 1 ? ` · ${f}× recipe` : ""}</span>
        </div>
        <span className={"cook-wake " + wake} title={wake === "on" ? "Screen will stay on" : wake === "none" ? "This browser can't keep the screen on" : "Screen may dim"}>
          {wake === "on" ? "☀ On" : "☾ Auto-lock"}
        </span>
      </div>
      <div className="cook-bar"><i style={{ width: (last ? (page / last) * 100 : 0) + "%" }} /></div>

      {page > 0 && (
        <div className="cook-tools">
          <button className={multi ? "pill on" : "pill"} onClick={toggleMulti}>☰ Show multiple steps</button>
        </div>
      )}
      {dueNow.map((t) => (
        <div key={t.id} className="cook-alarm" onClick={() => setTimers((ts) => ts.filter((x) => x.id !== t.id))}>⏰ Timer done: {t.label}. Tap to dismiss</div>
      ))}
      {timers.filter((t) => !t.fired).length > 0 && (
        <div className="cook-timers">
          {timers.filter((t) => !t.fired).map((t) => (
            <span key={t.id} className="cook-timer">⏱ {t.label} · <b>{fmtClock(Math.ceil((t.end - Date.now()) / 1000))}</b>
              <button aria-label="Cancel timer" onClick={() => setTimers((ts) => ts.filter((x) => x.id !== t.id))}>✕</button>
            </span>
          ))}
        </div>
      )}

      <div className="cook-body">
        {page === 0 && (
          <>
            <h2>Gather your <em>ingredients</em></h2>
            <p className="muted">Tap each one as you set it out.</p>
            {ingredientList}
            {!steps.length && <p className="note">This recipe doesn't have steps yet. Tap ✕ and then Edit to add them.</p>}
          </>
        )}
        {page > 0 && (multi ? [page, page + 1, page + 2].filter((n) => n <= last) : [page]).map((n) => stepBlock(n, n === page))}
        {done && <div className="cook-done"><p>🎉 That's the last step. Enjoy!</p><button className="btn" onClick={() => go("recipe/" + r.id)}>Back to recipe</button></div>}
      </div>

      {sheet && (
        <div className="cook-sheet" onClick={() => setSheet(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h3>Ingredients</h3>
            {ingredientList}
            <button className="btn" onClick={() => setSheet(false)}>Close</button>
          </div>
        </div>
      )}

      <div className="cook-nav">
        <button className="btn ghost" disabled={page === 0} onClick={() => goto(page - 1)}>‹ Back</button>
        {page > 0 && <button className="btn ghost cook-ing" onClick={() => setSheet(true)}>Ingredients</button>}
        <button className="btn" disabled={page >= last} onClick={() => goto(page + 1)}>{page === 0 ? "Start ›" : "Next ›"}</button>
      </div>
    </div>
  );
}
