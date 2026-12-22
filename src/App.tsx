import type { ReactNode } from "react";
import { useRoute } from "./router";
import { Library } from "./pages/Library";
import { RecipeView } from "./pages/RecipeView";
import { RecipeForm } from "./pages/RecipeForm";
import { Import } from "./pages/Import";
import { Lists, ListView } from "./pages/Lists";
import { Settings } from "./pages/Settings";
import { Plan } from "./pages/Plan";
import { Cook } from "./pages/Cook";
import { Pantry } from "./pages/Pantry";
import { Contents } from "./pages/Contents";
import { useSyncStatus } from "./sync";
import { useWho } from "./store";
import { WhoPicker } from "./Who";

const ICONS: Record<string, ReactNode> = {
  recipes: <><path d="M3 5.5c2.5-1 5.5-1 9 1v13c-3.5-2-6.5-2-9-1z" /><path d="M21 5.5c-2.5-1-5.5-1-9 1v13c3.5-2 6.5-2 9-1z" /></>,
  plan: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>,
  lists: <><path d="M10 7h10M10 12h10M10 17h10" /><path d="m4 7 1.3 1.3L7.5 6M4 12l1.3 1.3 2.2-2.3M4 17l1.3 1.3 2.2-2.3" /></>,
  add: <><circle cx="12" cy="12" r="8.5" /><path d="M12 8.5v7M8.5 12h7" /></>,
  more: <><circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" /></>,
};

export function App() {
  const [page, id, extra] = useRoute();
  const { status } = useSyncStatus();
  const who = useWho();
  if (!who) return <WhoPicker />;
  let view;
  switch (page) {
    case "recipe": view = <RecipeView key={id} id={id} />; break;
    case "new": view = <RecipeForm />; break;
    case "edit": view = <RecipeForm id={id} />; break;
    case "import": view = <Import />; break;
    case "lists": view = id ? <ListView id={id} /> : <Lists />; break;
    case "pantry": view = <Pantry />; break;
    case "cook": return <Cook id={id} scale={extra} />;
    case "plan": view = <Plan />; break;
    case "contents": view = <Contents />; break;
    case "settings": view = <Settings />; break;
    default: view = <Library />;
  }
  // Which tab a page belongs to, so the right tab stays lit on detail pages.
  const section = ({ recipe: "", edit: "", contents: "", new: "import", pantry: "lists" } as Record<string, string>)[page ?? ""] ?? (page || "");
  const tab = (p: string, label: string, icon: string) => (
    <a href={`#/${p}`} className={section === p ? "on" : ""} aria-current={section === p ? "page" : undefined}>
      <span className="ti">
        <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[icon]}</svg>
        {icon === "more" && ["passcode", "error", "offline"].includes(status) && <i className={`dot ${status}`} title={`Sync: ${status}`} />}
      </span>
      <span>{label}</span>
    </a>
  );
  return (
    <>
      <header className="top">
        <a href="#/" className="brand">Keri's Kitchen</a>
      </header>
      <main>{view}</main>
      <nav className="tabbar" aria-label="Main">
        {tab("", "Recipes", "recipes")}{tab("plan", "Plan", "plan")}{tab("lists", "Lists", "lists")}{tab("import", "Add", "add")}{tab("settings", "More", "more")}
      </nav>
    </>
  );
}
