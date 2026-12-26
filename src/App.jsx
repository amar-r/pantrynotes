import { readBookmarks, writePreference } from "./preferences";
import { formatDuration } from "./duration";
import { Fragment, useLayoutEffect, useState, useRef } from "react";
import {
  HashRouter,
  Link,
  useLocation,
  useNavigate,
  useParams,
  Routes,
  Route,
} from "react-router-dom";
import {
  Bookmark,
  Sun,
  Moon,
  Search,
  Clock3,
  Dices,
  ChevronDown,
  ArrowLeft,
  ArrowDownUp,
  X,
  Printer,
  Users,
  Weight,
  BookOpen,
  ChefHat,
} from "lucide-react";
import { useTheme } from "./contexts/ThemeContext";
import SEO from "./components/SEO";
import WakeLockToggle from "./components/WakeLockToggle";
import original from "./data/recipes.json";
import grill from "./data/traeger.json";
import { useReviews, Reviews, Rating, average } from "./Reviews";

const recipes = [
  ...grill.recipes,
  ...original.slice().sort((a, b) => b.id - a.id),
];
const flavorNotes = {
  3: "Chili powder, cumin & a dash of hot sauce",
  4: "Slow-smoked pork with a brown sugar crust",
  5: "Smoked paprika, garlic & a pinch of cayenne",
  6: "Crispy edges, sharp cheddar & toasted buns",
  8: "Smoked paprika & melted Parmesan",
  9: "Sharp cheddar & a hint of mustard",
  10: "Honey, garlic & coconut aminos",
};
const filters = [
  "All",
  "Grilled",
  "Chicken",
  "Beef",
  "Pork",
  "Seasoning",
  "30 min or less",
];
// Planning times include required waits. Quinoa cooking time is unspecified.
const minutes = [0, 75, 25, 5, 720, 5, 15, 270, 45, 88, 45];
const requiresGrains = (recipe) => [1, 2, 7].includes(recipe.id);
const prep = {
  1: "Includes at least 30 min marinating",
  2: "Allow extra time if starting with dry quinoa",
  7: "30 min with chilled rice · Chill for at least 4 hours",
};
function timeLabel(r, compact) {
  if (prep[r.id]) {
    const duration = formatDuration(minutes[r.id] + " minutes", compact);
    return compact ? duration + "+" : "At least " + duration;
  }
  return compact
    ? formatDuration(r.cookTime, true).replace("hours", "hr")
    : formatDuration(r.cookTime);
}
function YieldIcon({ r }) {
  return r.tags.includes("Seasoning") ? <Weight /> : <Users />;
}
function Save({ r, saved, toggle }) {
  const on = saved.includes(r.id);
  return (
    <button
      className="save"
      aria-label={(on ? "Unsave " : "Save ") + r.title}
      aria-pressed={on}
      onClick={() => toggle(r.id)}
    >
      <Bookmark fill={on ? "currentColor" : "none"} />
    </button>
  );
}
function Cookbook() {
  const { pathname, state } = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const reviews = useReviews();
  const [saved, set] = useState(() => readBookmarks(recipes));
  const [temporary, setTemporary] = useState(false);
  const [mealsOnly, setMealsOnly] = useState(true);
  const [query, search] = useState(""),
    [tag, filter] = useState("All"),
    [order, sort] = useState("A–Z");
  function toggle(id) {
    const next = saved.includes(id)
      ? saved.filter((i) => i !== id)
      : [...saved, id];
    set(next);
    setTemporary(!writePreference("pn-saved", JSON.stringify(next)));
  }
  function reset() {
    filter("All");
    search("");
  }
  const only = pathname === "/saved";
  const savedSection = only || (pathname.startsWith("/recipe/") && state?.only);
  const shared = { saved, toggle, reviews };
  const lastRow = useRef(null);
  function remember(id) {
    lastRow.current = { id, pathname, y: window.scrollY };
  }
  useLayoutEffect(() => {
    const previous = lastRow.current;
    if (previous?.pathname === pathname) {
      const row = document.getElementById("dish-" + previous.id);
      lastRow.current = null;
      if (row) {
        window.scrollTo(0, previous.y);
        row.focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <header>
        <nav>
          <Link className="brand" to="/" onClick={reset}>
            <ChefHat />
            PantryNotes
          </Link>
          <Link
            aria-current={pathname === "/" ? "page" : undefined}
            className={!savedSection ? "active" : ""}
            onClick={reset}
            to="/"
          >
            <BookOpen />
            Recipes
          </Link>
          <Link
            aria-current={only ? "page" : undefined}
            className={savedSection ? "active" : ""}
            onClick={reset}
            to="/saved"
          >
            <Bookmark />
            Saved {saved.length || ""}
          </Link>
          <button
            onClick={toggleTheme}
            aria-label={isDark ? "Light mode" : "Dark mode"}
          >
            {isDark ? <Sun /> : <Moon />}
          </button>
        </nav>
      </header>
      <main>
        {temporary && (
          <p role="status" className="notice">
            Your browser couldn’t save changes. Bookmarks will only last until
            you reload this page.
          </p>
        )}
        <Routes>
          <Route
            path="/recipe/:id"
            element={<Detail key={pathname} {...shared} />}
          />
          <Route
            path="*"
            element={
              <Index
                {...{
                  ...shared,
                  remember,
                  mealsOnly,
                  setMealsOnly,
                  only,
                  query,
                  search,
                  tag,
                  filter,
                  order,
                  sort,
                  reset,
                }}
              />
            }
          />
        </Routes>
      </main>
    </>
  );
}
function Index({
  mealsOnly,
  setMealsOnly,
  remember,
  saved,
  toggle,
  reviews,
  only,
  query,
  search,
  tag,
  filter,
  order,
  sort,
  reset,
}) {
  const navigate = useNavigate();
  const rows = (r) => reviews.data.filter((x) => x.recipe === r.id);
  const list = recipes.filter(
    (r) =>
      (!only || saved.includes(r.id)) &&
      (tag === "All" ||
        (tag === "30 min or less"
          ? minutes[r.id] <= 30 &&
            !prep[r.id] &&
            (!mealsOnly || !r.tags.includes("Seasoning"))
          : r.tags.includes(tag))) &&
      [r.title, ...r.ingredients, ...r.tags]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === "Quickest")
    list.sort(
      (a, b) =>
        Number(requiresGrains(a)) - Number(requiresGrains(b)) ||
        minutes[a.id] - minutes[b.id],
    );
  if (order === "Highest rated")
    list.sort((a, b) => average(rows(b)) - average(rows(a)));
  if (order === "A–Z") list.sort((a, b) => a.title.localeCompare(b.title));
  const meals = list.filter((r) => !r.tags.includes("Seasoning"));
  const choices = meals.length > 1 ? meals : list;
  function drawRecipe() {
    const picked = choices[Math.floor(Math.random() * choices.length)];
    remember(picked.id);
    navigate("/recipe/" + picked.id, { state: { only } });
  }
  return (
    <>
      <SEO description="Browse family recipes, pellet grill dinners and homemade seasonings." />
      <section className="intro">
        <h1>
          {only ? (
            <>
              Saved <em>recipes</em>
            </>
          ) : (
            <>
              What’s <em>cooking?</em>
            </>
          )}
        </h1>
        {only && saved.length > 0 && (
          <p className="scope-note">
            Bookmarks are saved in this browser only.
          </p>
        )}
        <div className="search">
          <Search />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            aria-label="Search recipes or ingredients"
            placeholder="Search recipes or ingredients"
          />
          {query && (
            <button aria-label="Clear search" onClick={() => search("")}>
              <X />
            </button>
          )}
        </div>
      </section>
      <section className="catalog">
        <div className="bar">
          <h2 className="collection">
            <label>
              {tag === "All"
                ? only
                  ? "Bookmarks"
                  : "All recipes"
                : tag === "Seasoning"
                  ? "Seasonings"
                  : tag}
              <small aria-live="polite">({list.length})</small>
              <ChevronDown aria-hidden="true" />
              <select
                aria-label="Filter recipes"
                value={tag}
                onChange={(e) => filter(e.target.value)}
              >
                {filters.map((name) => (
                  <option key={name} value={name}>
                    {name === "All"
                      ? only
                        ? "All bookmarks"
                        : "All recipes"
                      : name === "Seasoning"
                        ? "Seasonings"
                        : name}
                  </option>
                ))}
              </select>
            </label>
          </h2>
          {choices.length > 1 && (
            <button
              className="draw"
              onClick={drawRecipe}
              title="Open a random recipe from these results"
            >
              <Dices />
              <span>Surprise me</span>
            </button>
          )}
          <label className="sort">
            <ArrowDownUp />
            {order}
            <select
              aria-label="Sort recipes"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              {[
                "Newest",
                "Quickest",
                ...(reviews.enabled ? ["Highest rated"] : []),
                "A–Z",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        {tag === "30 min or less" && (
          <div className="quick-options">
            <label>
              <input
                type="checkbox"
                checked={mealsOnly}
                onChange={(e) => setMealsOnly(e.target.checked)}
              />
              Meals only
            </label>
            <span>
              {mealsOnly
                ? "Meals ready from scratch in 30 minutes or less."
                : "Includes seasonings. Their times cover mixing only."}
            </span>
          </div>
        )}
        {list.map((r, index) => {
          return (
            <Fragment key={r.id}>
              {order === "Quickest" &&
                index === 0 &&
                !requiresGrains(r) &&
                list.some(requiresGrains) && (
                  <div className="sort-help">
                    <h3>From scratch</h3>Quickest first in each group. Recipes
                    that need cooked grains follow below.
                  </div>
                )}
              {order === "Quickest" &&
                requiresGrains(r) &&
                (index === 0 || !requiresGrains(list[index - 1])) && (
                  <div className="sort-help">
                    <h3>With cooked grains</h3>Times include chilling and
                    marinating. Add time to cook the rice or quinoa.
                  </div>
                )}
              <div className="row">
                <Link
                  id={"dish-" + r.id}
                  onClick={() => remember(r.id)}
                  to={"/recipe/" + r.id}
                  state={{ only }}
                >
                  <div className="name">
                    <h3>{r.title}</h3>
                    <div className="recipe-note">
                      {prep[r.id] || flavorNotes[r.id]}
                    </div>
                  </div>
                  <div className="recipe-meta">
                    <span className="time">
                      <Clock3 />
                      {timeLabel(r, true)}
                    </span>
                    {reviews.enabled ? (
                      <Rating rows={rows(r)} />
                    ) : (
                      <span className="time yield">
                        <YieldIcon r={r} />
                        {r.servings
                          .replace("Serves 4 with leftovers", "4 + leftovers")
                          .replace(" servings", "")
                          .replace("Seasons 2 lbs of meat", "2 lbs of meat")
                          .replace("For 1-2 lbs chicken", "1–2 lbs chicken")}
                      </span>
                    )}
                  </div>
                </Link>
                <Save {...{ r, saved, toggle }} />
              </div>
            </Fragment>
          );
        })}
        {!list.length && (
          <div className="empty">
            {only && !saved.length ? (
              <>
                <p>Bookmark a recipe to save it on this device.</p>
                <Link to="/" onClick={reset}>
                  Browse recipes
                </Link>
              </>
            ) : (
              <>
                <p>No recipes match your search and filters.</p>
                <button onClick={reset}>Clear search and filters</button>
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}
function Jump({ to, children }) {
  return (
    <button
      className="jump"
      onClick={() => {
        const target = document.getElementById(to);
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
      }}
    >
      {children || to}
    </button>
  );
}
function Ingredients({ r }) {
  const key = "pn-checks-" + r.id;
  const [checked, set] = useState(() => {
    try {
      const previous = JSON.parse(sessionStorage.getItem(key));
      return Array.isArray(previous)
        ? r.ingredients.filter(
            (line) => !line.endsWith(":") && previous.includes(line),
          )
        : [];
    } catch {
      return [];
    }
  });
  const [undo, setUndo] = useState(null);
  function update(next) {
    setUndo(null);
    set(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Keep checks in memory when storage is blocked. */
    }
  }
  return (
    <section>
      <div className="section-head">
        <h2 id="Ingredients" tabIndex={-1}>
          Ingredients
        </h2>
      </div>
      <div className="progress">
        <span role="status">
          {checked.length} of{" "}
          {r.ingredients.filter((x) => !x.endsWith(":")).length} checked
        </span>
        <button
          disabled={!checked.length && !undo}
          onClick={() => {
            if (undo) update(undo);
            else {
              update([]);
              setUndo(checked);
            }
          }}
        >
          {undo ? "Undo reset" : "Reset"}
        </button>
      </div>
      {r.ingredients.map((line) =>
        line.endsWith(":") ? (
          <strong
            key={line}
            id={line === "Marinade:" ? "marinade" : undefined}
            tabIndex={line === "Marinade:" ? -1 : undefined}
          >
            {line.slice(0, -1)}
          </strong>
        ) : (
          <label key={line}>
            <input
              type="checkbox"
              checked={checked.includes(line)}
              onChange={(e) =>
                update(
                  e.target.checked
                    ? [...checked, line]
                    : checked.filter((x) => x !== line),
                )
              }
            />
            <span>{line}</span>
          </label>
        ),
      )}
      {r.id === 1 && <Jump to="marinade-step">Back to step 1</Jump>}
    </section>
  );
}
function Detail({ saved, toggle, reviews }) {
  const { id } = useParams(),
    { state } = useLocation();
  const r = recipes.find((x) => String(x.id) === id);
  const title = useRef(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [id]);
  if (!r)
    return (
      <section className="empty">
        Recipe not found. <Link to="/">Browse recipes</Link>
      </section>
    );
  const rows = reviews.data.filter((x) => x.recipe === r.id);
  return (
    <div className="detail">
      <SEO
        title={r.title}
        description={r.description}
        url={"/#/recipe/" + id}
        type="article"
      />
      <div className="tools">
        <Link to={state?.only ? "/saved" : "/"}>
          <ArrowLeft /> {state?.only ? "Saved" : "Recipes"}
        </Link>
        <WakeLockToggle />
        <button aria-label="Print recipe" onClick={() => window.print()}>
          <Printer />
        </button>
        <Save {...{ r, saved, toggle }} />
      </div>
      <h1 ref={title} tabIndex={-1}>
        {r.title}
      </h1>
      <p>{r.description}</p>
      <div className="meta">
        <span>
          <Clock3 />
          {timeLabel(r, false)}
        </span>
        <span>
          <YieldIcon r={r} />
          {r.servings}
        </span>
        <button
          hidden={!reviews.enabled}
          onClick={() => document.getElementById("reviews").scrollIntoView()}
        >
          {rows.length ? <Rating rows={rows} /> : "Rate & comment"}
        </button>
      </div>
      {prep[r.id] && (
        <p className="timing">
          {r.id === 7
            ? "Allow 4 hours to chill cooked rice and 30 minutes to stir-fry. If the rice is already cold, start at step 2."
            : r.id === 2
              ? "Allow 25 minutes for the chicken, sauce and broccoli. If you’re starting with dry quinoa, allow extra time to cook it."
              : r.cookTime +
                ". Start with 2 cups of cooked brown rice or quinoa."}
        </p>
      )}
      {r.timing && <p className="timing">{formatDuration(r.timing)}</p>}
      <div className="jumps">
        <Jump to="Ingredients" />
        <Jump to="Directions" />
      </div>
      <div className="method">
        <Ingredients r={r} />
        <section>
          <div className="section-head">
            <h2 id="Directions" tabIndex={-1}>
              Directions
            </h2>
            <Jump to="Ingredients" />
          </div>
          <ol>
            {r.instructions.map((line, i) => (
              <li
                key={i}
                id={r.id === 1 && i === 0 ? "marinade-step" : undefined}
                tabIndex={r.id === 1 && i === 0 ? -1 : undefined}
              >
                {formatDuration(line)}
                {r.id === 1 && i === 0 && (
                  <Jump to="marinade">See marinade amounts</Jump>
                )}
              </li>
            ))}
          </ol>
          {r.application && (
            <>
              <h3>How to use the seasoning</h3>
              <ol>
                {r.application.map((line) => (
                  <li key={line}>{formatDuration(line)}</li>
                ))}
              </ol>
            </>
          )}
          <aside>
            <h3>{r.timing ? "Ideas for leftovers" : "Kitchen notes"}</h3>
            {r.notes}
          </aside>
          {r.timing && (
            <details>
              <summary>How to store leftovers</summary>
              <p>{grill.storage}</p>
              {grill.links.map(([label, url]) => (
                <p key={label}>
                  <a href={url}>{label}</a>
                </p>
              ))}
            </details>
          )}
        </section>
      </div>
      <Reviews {...reviews} rows={rows} id={r.id} />
    </div>
  );
}
export default function App() {
  return (
    <HashRouter>
      <Cookbook />
    </HashRouter>
  );
}
