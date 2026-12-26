import { useEffect, useState, useCallback } from "react";
import { Star } from "lucide-react";
async function api(body) {
  const response = await fetch(
    "/api/reviews",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(result.message), { status: response.status });
  return result;
}
export function useReviews() {
  const [state, set] = useState({ data: [], status: "Loading reviews…" });
  const [version, bump] = useState(0);
  const refresh = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    let live = true;
    api()
      .then((result) => {
        if (live)
          set({
            ...result,
            status: "",
            enabled: result.user || result.canSend || result.data.length > 0,
          });
      })
      .catch(() => {
        if (live)
          set({ data: [], status: "Could not load reviews. Please retry." });
      });
    return () => {
      live = false;
    };
  }, [version]);
  return { ...state, refresh };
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
export function Reviews({ id, rows, user, canSend, status, refresh }) {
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
          ) : user || canSend ? (
            <p>Be the first to rate this recipe.</p>
          ) : null}
          {user || canSend ? (
            <ReviewForm
              key={id + ":" + user + ":" + mine?.updated}
              {...{ user, mine, id, refresh }}
            />
          ) : (
            <p>Email verification is temporarily unavailable.</p>
          )}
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
      if (e.status === 401) refresh();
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
        if (sent) {
          await api({
            action: "verify",
            email,
            code: fields.get("otp").trim(),
          });
          refresh();
        } else {
          await api({ action: "send", email });
          send(true);
        }
      } else {
        if (!stars) throw Error("Select a star rating.");
        await api({
          action: "save",
          recipe: id,
          stars,
          name: fields.get("name"),
          comment: fields.get("comment"),
        });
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
                ? "Enter the six-digit code sent to " +
                  email +
                  ". It expires in 10 minutes."
                : "Verify your email to rate or comment. Your address stays private."}
            </p>
            {sent ? (
              <input
                aria-label="Email code"
                key="otp"
                name="otp"
                pattern="[0-9]{6}"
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
                    await api({ action: "remove", recipe: id });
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
                  await api({ action: "logout" });
                  refresh();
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
