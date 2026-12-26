const day = 86400;
const cookie = "__Host-pantry";
const encoder = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
function reply(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });
}
const error = (message, status = 400) => reply({ message }, status);
const unavailable = () =>
  error("Email verification is temporarily unavailable. Try again later.", 503);

// One serialized D1 write reserves a slot before contacting Resend.
// Never refund failures or timeouts. The 75/day limit implies <=2325 in any 31 days.
const reserve = `INSERT INTO deliveries(sent,account,network)
 SELECT ?1,?2,?3 WHERE
 NOT EXISTS(SELECT 1 FROM deliveries WHERE pause_until>?1)
 AND NOT EXISTS(SELECT 1 FROM deliveries WHERE sent>=?1)
 AND NOT EXISTS(SELECT 1 FROM deliveries WHERE account=?2 AND sent>?1-90)
 AND (SELECT count(*) FROM deliveries WHERE sent>?1-86400)<75
 AND (SELECT count(*) FROM deliveries WHERE account=?2 AND sent>?1-86400)<4
 AND (SELECT count(*) FROM deliveries WHERE network=?3 AND sent>?1-3600)<10
 RETURNING sent`;

async function deliver({ sql, now, account, network, email, sign, key, send }) {
  const slot = await sql(reserve, now, account, network).first();
  if (!slot)
    return error(
      "Too many code requests. Wait at least 90 seconds. If the daily limit is reached, try again tomorrow.",
      429,
    );
  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
  ).padStart(6, "0");
  let result;
  try {
    result = await send("https://api.resend.com/emails", {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "Idempotency-Key": "pantry-" + now,
      },
      body: JSON.stringify({
        from: "PantryNotes <verify@auth.pantrynotes.com>",
        to: [email],
        subject: "Your PantryNotes sign-in code",
        text:
          "Your PantryNotes code is " +
          code +
          ". It expires in 10 minutes. If you did not request this code, ignore this email.",
      }),
    });
  } catch (err) {
    // Record a classification only. Do not store addresses, keys or provider messages.
    const category = /timeout/i.test(err.name)
      ? "timeout"
      : /header/i.test(err.message)
        ? "headers"
        : /invocation/i.test(err.message)
          ? "binding"
          : /network|connection|dns|internal|socket/i.test(err.message)
            ? "network"
            : "transport";
    await sql(
      "UPDATE deliveries SET outcome=? WHERE sent=?",
      category,
      now,
    ).run();
    return unavailable();
  }
  const used = (name) =>
    Number.parseInt(result.headers.get("x-resend-" + name + "-quota"), 10);
  let pause = 0;
  if (!result.ok)
    pause = now + Math.max(60, Number(result.headers.get("retry-after")) || 0);
  if (used("daily") >= 75) pause = Math.max(pause, now + day - (now % day));
  if (used("monthly") >= 2400) pause = Math.max(pause, now + day);
  const proof = result.ok
    ? await sign("code:" + account + ":" + now + ":" + code)
    : null;
  await sql(
    "UPDATE deliveries SET proof=?, pause_until=?, outcome=? WHERE sent=?",
    proof,
    pause,
    String(result.status),
    now,
  ).run();
  await sql(
    "DELETE FROM deliveries WHERE sent<=? AND pause_until<=?",
    now - day,
    now,
  ).run();
  await sql("DELETE FROM sessions WHERE expires<=?", now).run();
  return result.ok ? reply({ ok: true }) : unavailable();
}

export async function handle(
  request,
  env,
  now = Math.floor(Date.now() / 1000),
  send = (url, options) => globalThis.fetch(url, options),
) {
  const url = new URL(request.url);
  if (url.pathname != "/api/reviews") return error("Not found", 404);
  const sql = (query, ...values) =>
    values.length
      ? env.DB.prepare(query).bind(...values)
      : env.DB.prepare(query);
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.AUTH_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sign = async (value) =>
    hex(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  const token = request.headers
    .get("cookie")
    ?.match(/(?:^|; *)__Host-pantry=([a-f0-9]{64})(?:;|$)/)?.[1];
  const digest = token ? await sign("session:" + token) : null;
  const account = digest
    ? (
        await sql(
          "SELECT account FROM sessions WHERE token=? AND expires>?",
          digest,
          now,
        ).first()
      )?.account
    : null;
  if (request.method === "GET") {
    const { results } = await sql(
      "SELECT recipe,stars,nickname,comment,updated,account IS ? AS mine FROM reviews ORDER BY updated DESC",
      account || null,
    ).all();
    return reply({
      user: !!account,
      canSend: !!env.RESEND_API_KEY,
      data: results,
    });
  }
  if (
    request.method !== "POST" ||
    request.headers.get("origin") !== url.origin ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return error("Invalid request.", 403);
  if (!(
    Number(request.headers.get("content-length")) > 0 &&
    Number(request.headers.get("content-length")) <= 12000
  ))
    return error("Invalid request size.", 413);
  const body = await request.json().catch(() => null);
  const action = body?.action;
  const login = (value, seconds) =>
    reply({ ok: true }, 200, {
      "Set-Cookie":
        cookie +
        "=" +
        value +
        "; Max-Age=" +
        seconds +
        "; HttpOnly; Secure; SameSite=Lax; Path=/",
    });
  if (action === "logout") {
    if (digest) await sql("DELETE FROM sessions WHERE token=?", digest).run();
    return login("", 0);
  }
  if (action === "send" || action === "verify") {
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (
      email.length > 254 ||
      !/^[-a-z0-9._+%]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)
    )
      return error("Enter a valid email address.");
    const id = await sign("email:" + email);
    if (action === "send") {
      if (!env.RESEND_API_KEY) return unavailable();
      const network = await sign(
        "ip:" + request.headers.get("CF-Connecting-IP"),
      );
      return deliver({
        sql,
        now,
        account: id,
        network,
        email,
        sign,
        key: env.RESEND_API_KEY,
        send,
      });
    }
    const invalid = () =>
      error(
        "Invalid or expired code. Check your latest email or request another code.",
      );
    if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code))
      return invalid();
    const latest = await sql(
      "SELECT sent FROM deliveries WHERE account=? ORDER BY sent DESC LIMIT 1",
      id,
    ).first();
    if (!latest) return invalid();
    const proof = await sign(
      "code:" + id + ":" + latest.sent + ":" + body.code,
    );
    const check = await sql(
      `UPDATE deliveries SET tries=tries+1,proof=CASE WHEN proof=?1 THEN NULL ELSE proof END
 WHERE sent=?2 AND sent>?3 AND account=?4 AND proof IS NOT NULL AND tries<5
 AND sent=(SELECT max(sent) FROM deliveries WHERE account=?4) RETURNING proof`,
      proof,
      latest.sent,
      now - 600,
      id,
    ).first();
    if (!check || check.proof !== null) return invalid();
    const value = hex(crypto.getRandomValues(new Uint8Array(32)));
    await sql(
      "INSERT INTO sessions VALUES(?,?,?)",
      await sign("session:" + value),
      id,
      now + 30 * day,
    ).run();
    return login(value, 30 * day);
  }
  if (!account) return error("Please sign in again.", 401);
  const { recipe, stars } = body;
  if (![2, 3, 4, 5, 6, 8, 10, 11].includes(recipe))
    return error("Unknown recipe.");
  if (action === "remove")
    await sql(
      "DELETE FROM reviews WHERE account=? AND recipe=?",
      account,
      recipe,
    ).run();
  else if (action === "save") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (
      !Number.isInteger(stars) ||
      stars < 1 ||
      stars > 5 ||
      !name ||
      name.length > 40 ||
      name.includes("@") ||
      typeof body.comment !== "string" ||
      body.comment.length > 1500
    )
      return error("Check your rating, public name and comment.");
    await sql(
      "INSERT OR REPLACE INTO reviews VALUES(?,?,?,?,?,?)",
      account,
      recipe,
      stars,
      name,
      body.comment.trim(),
      now * 1000,
    ).run();
  } else return error("Invalid request.");
  return reply({ ok: true });
}
export default {
  async fetch(request, env) {
    if (!env.AUTH_SECRET) return unavailable();
    try {
      return await handle(request, env);
    } catch {
      return error("Reviews are temporarily unavailable.", 503);
    }
  },
};
