import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { handle } from "../worker/index.js";

const origin = "https://pantrynotes.com";
const start = 1800000000;
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("worker/migrations/0001_reviews.sql", "utf8"));
  db.exec(readFileSync("worker/migrations/0002_outcome.sql", "utf8"));
  const env = {
    AUTH_SECRET: "test",
    RESEND_API_KEY: "mock",
    DB: {
      prepare(query) {
        const stmt = db.prepare(query);
        return {
          bind(...args) {
            return {
              first: () => stmt.get(...args),
              run: () => stmt.run(...args),
              all: () => ({ results: stmt.all(...args) }),
            };
          },
        };
      },
    },
  };
  const messages = [];
  async function call(
    body,
    time = 0,
    cookie = "",
    ip = "1",
    response = new Response(),
  ) {
    const data = JSON.stringify(body);
    const request = new Request(origin + "/api/reviews", {
      method: body ? "POST" : "GET",
      headers: {
        origin,
        cookie,
        "CF-Connecting-IP": ip,
        "Content-Type": "application/json",
        "Content-Length": String(data?.length || 0),
      },
      body: data,
    });
    return handle(request, env, start + time, async (_, options) => {
      messages.push(JSON.parse(options.body).text.match(/\d{6}/)[0]);
      if (!response) throw Error("timeout");
      return response;
    });
  }
  return { call, messages };
}
const { call, messages } = fixture();
const send = { action: "send", email: "me@example.org" };
const save = {
  action: "save",
  recipe: 2,
  stars: 4,
  name: "Cook",
  comment: "Great",
};
assert.equal((await call(save)).status, 401);
assert.equal((await call(send)).status, 200);
assert.equal((await call(send, 89)).status, 429);
const verify = { ...send, action: "verify", code: messages[0] };
const attempts = await Promise.all([call(verify, 2), call(verify, 2)]);
assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
const cookie = attempts
  .find((r) => r.ok)
  .headers.get("set-cookie")
  .split(";")[0];
assert.equal((await call({ ...save, stars: 6 }, 3, cookie)).status, 400);
await call(save, 4, cookie);
await call({ ...save, stars: 5 }, 5, cookie);
const other = { ...send, email: "other@example.org" };
await call(other, 6);
const second = (
  await call({ ...other, action: "verify", code: messages[1] }, 7)
).headers
  .get("set-cookie")
  .split(";")[0];
await call(save, 8, second);
const publicRows = await (await call()).json();
assert.deepEqual(
  publicRows.data.map((r) => r.stars),
  [4, 5],
);
assert(!JSON.stringify(publicRows).includes("example.org"));
await call({ action: "remove", recipe: 2 }, 9, second);
assert.equal(
  (await (await call(undefined, 10, cookie)).json()).data[0].mine,
  1,
);
await call({ action: "logout" }, 11, cookie);
assert.equal((await call(save, 12, cookie)).status, 401);
await call(send, 100);
assert.equal(
  (await call({ ...verify, code: messages.at(-1) }, 700)).status,
  400,
);
await call(send, 701);
const code = messages.at(-1);
for (let i = 0; i < 5; i++)
  await call({ ...verify, code: code === "123456" ? "123457" : "123456" }, 702);
assert.equal((await call({ ...verify, code }, 703)).status, 400);
const budget = fixture();
const request = (i, t) =>
  budget.call({ ...send, email: i + "@example.org" }, t, "", String(i));
for (let i = 0; i < 74; i++) assert.equal((await request(i, i)).status, 200);
await Promise.all(
  Array.from({ length: 20 }, (_, i) => request(i + 74, 74 + i)),
);
assert.equal(budget.messages.length, 75);
assert.equal((await request(200, 86399)).status, 429);
assert.equal((await request(200, 86400)).status, 200);
const failures = fixture();
for (let i = 0; i < 5; i++) await failures.call(send, i * 100, "", "1", null);
assert.equal(failures.messages.length, 4);
for (const [name, value] of [
  ["daily", 75],
  ["monthly", 2400],
]) {
  const shared = fixture();
  await shared.call(
    send,
    0,
    "",
    "1",
    new Response(null, {
      headers: { ["x-resend-" + name + "-quota"]: String(value) },
    }),
  );
  assert.equal((await shared.call(other, 120)).status, 429);
  assert.equal(shared.messages.length, 1);
}
console.log(
  "Review ownership, OTP, concurrent reservations, expiry, failures and shared quotas passed.",
);
