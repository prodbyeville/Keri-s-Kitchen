import { PEOPLE, setWho, useWho } from "./store";

/** First screen on a new device: pick whose plan, lists and favorites to show. */
export function WhoPicker() {
  return (
    <main className="who">
      <p className="kicker">The family recipe book</p>
      <h1>Keri's <em>Kitchen</em></h1>
      <h2>Who's cooking?</h2>
      <div className="whogrid">
        {PEOPLE.map((p) => <button key={p} onClick={() => setWho(p)}><span>{p[0]}</span>{p}</button>)}
      </div>
      <p className="muted small">Everyone shares the recipes. Your meal plan, lists, pantry and favorites are your own. You can switch anytime under More.</p>
    </main>
  );
}

/** Small "Keri's plan · Switch" line for pages that show one person's things. */
export function WhoLine({ what }: { what: string }) {
  const who = useWho();
  return <p className="kicker wholine">{who}'s {what} · <a href="#/settings">Switch</a></p>;
}

export function WhoSwitch() {
  const who = useWho();
  return (
    <div className="whoswitch" role="radiogroup" aria-label="Who's using the app">
      {PEOPLE.map((p) => <button key={p} role="radio" aria-checked={p === who} className={p === who ? "pill on" : "pill"} onClick={() => setWho(p)}>{p}</button>)}
    </div>
  );
}
