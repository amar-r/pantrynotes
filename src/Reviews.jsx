import { useEffect, useState, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";
import { Star } from "lucide-react";
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } =
  import.meta.env;
const db =
  url && key
    ? createClient(url, key, { auth: { detectSessionInUrl: false } })
    : null;
export function useReviews() {
  const [user, set] = useState(null),
    [data, load] = useState([]),
    [status, msg] = useState(
      db
        ? "Loading reviews…"
        : "Ratings and comments are currently unavailable.",
    );
  const [version, bump] = useState(0);
  const refresh = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    if (!db) return;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_, session) =>
      set(session?.user.id || null),
    );
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!db) return;
    let live = true;
    load([]);
    msg("Loading reviews…");
    db.rpc("pantry_reviews").then(({ data, error }) => {
      if (live) {
        load(data || []);
        msg(error ? "Could not load reviews. Please retry." : "");
      }
    });
    return () => {
      live = false;
    };
  }, [user, version]);
  return { user, data, status, refresh, enabled: Boolean(db) };
}
export function average(rows) {
  return rows.length ? rows.reduce((a, r) => a + r.stars, 0) / rows.length : 0;
}
export function Rating({ rows }) {
  return (
    <span className="rating">
      <Star size={16} fill={rows.length ? "currentColor" : "none"} />
      {rows.length
        ? average(rows).toFixed(1) + " (" + rows.length + ")"
        : "Unrated"}
    </span>
  );
}
export function Reviews({ id, rows, user, status, refresh }) {
  const mine = rows.find((r) => r.mine);
  return (
    <section id="reviews">
      <h2>Ratings & comments</h2>
      {status ? (
        <p role="status">
          {status}{" "}
          {status.startsWith("Could") && (
            <button onClick={refresh}>Retry</button>
          )}
        </p>
      ) : (
        <>
          {rows.length ? (
            <Rating rows={rows} />
          ) : (
            <p>Be the first to rate this recipe.</p>
          )}
          <ReviewForm
            key={user + ":" + mine?.updated}
            {...{ user, mine, id, refresh }}
          />
          {rows.map((row, i) => (
            <article key={i}>
              <strong>{row.nickname}</strong> ·{" "}
              {new Date(row.updated).toLocaleDateString()}{" "}
              <Rating rows={[row]} />
              <p>{row.comment}</p>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
function ReviewForm({ user, mine, id, refresh }) {
  const [email, setEmail] = useState(""),
    [sent, send] = useState(false),
    [stars, rate] = useState(mine?.stars || 0),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function run(task) {
    wait(true);
    warn("");
    try {
      await task();
    } catch (e) {
      warn(e.message || "Please try again.");
    } finally {
      wait(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    run(async () => {
      if (!user) {
        const { error } = sent
          ? await db.auth.verifyOtp({
              email,
              token: fields.get("otp").trim(),
              type: "email",
            })
          : await db.auth.signInWithOtp({ email });
        if (error) throw error;
        send(true);
      } else {
        if (!stars) throw Error("Select a star rating.");
        const { error } = await db.rpc("save_review", {
          dish: id,
          score: stars,
          alias_name: fields.get("name"),
          body: fields.get("comment"),
        });
        if (error) throw error;
        refresh();
      }
    });
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {!user ? (
          <>
            <p>
              {sent
                ? "Enter the code sent to " + email
                : "Verify your email to rate or comment. Your address stays private."}
            </p>
            {sent ? (
              <input
                aria-label="Email code"
                name="otp"
                autoComplete="one-time-code"
                inputMode="numeric"
                placeholder="Email code"
                required
              />
            ) : (
              <input
                aria-label="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
                type="email"
                autoComplete="email"
                placeholder="Email address"
                required
              />
            )}
            <button className="primary">
              {sent ? "Verify code" : "Send code"}
            </button>
            {sent && (
              <button
                type="button"
                onClick={() => {
                  send(false);
                  warn("");
                }}
              >
                Change email or resend
              </button>
            )}
          </>
        ) : (
          <>
            <div className="stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-label={n + " stars"}
                  aria-pressed={stars === n}
                  onClick={() => rate(n)}
                >
                  <Star fill={stars >= n ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
            <input
              name="name"
              aria-label="Public name"
              placeholder="Public name"
              defaultValue={mine?.nickname}
              required
              maxLength={40}
              pattern="[^@]+"
            />
            <textarea
              aria-label="Comment"
              name="comment"
              placeholder="Add a public comment (optional)"
              maxLength={1500}
              defaultValue={mine?.comment}
            />
            <button className="primary">
              {mine ? "Update review" : "Post review"}
            </button>
            {mine && (
              <button
                type="button"
                onClick={() =>
                  confirm("Delete your review?") &&
                  run(async () => {
                    const { error } = await db.rpc("remove_review", {
                      dish: id,
                    });
                    if (error) throw error;
                    refresh();
                  })
                }
              >
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                run(async () => {
                  const { error } = await db.auth.signOut();
                  if (error) throw error;
                })
              }
            >
              Sign out
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
