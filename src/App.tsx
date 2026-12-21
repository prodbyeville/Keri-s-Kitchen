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
import { useSyncStatus } from "./sync";

export function App() {
  const [page, id, extra] = useRoute();
  const { status } = useSyncStatus();
  let view;
  switch (page) {
    case "recipe": view = <RecipeView key={id} id={id} />; break;
    case "new": view = <RecipeForm />; break;
    case "edit": view = <RecipeForm id={id} />; break;
    case "import": view = <Import />; break;
    case "lists": view = id ? <ListView id={id} /> : <Lists />; break;
    case "cook": return <Cook id={id} scale={extra} />;
    case "pantry": view = <Pantry />; break;
    case "plan": view = <Plan />; break;
    case "settings": view = <Settings />; break;
    default: view = <Library />;
  }
  const tab = (p: string, label: string) => (
    <a href={`#/${p}`} className={(page || "") === p ? "on" : ""}>{label}</a>
  );
  return (
    <>
      <header className="top">
        <a href="#/" className="brand">Keri's <em>Kitchen</em></a>
        <a href="#/settings" className={`dot ${status}`} title={`Sync: ${status}`} aria-label={`Sync ${status}`} />
        <nav>{tab("", "Recipes")}{tab("plan", "Plan")}{tab("lists", "Lists")}{tab("import", "Add")}{tab("settings", "More")}</nav>
      </header>
      <main>{view}</main>
    </>
  );
}
