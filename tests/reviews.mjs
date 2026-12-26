import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
let pg = new PGlite();
const sql = (q) => pg.exec(q);
await sql(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid',true)::uuid$$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);`);
await sql(fs.readFileSync("reviews.sql", "utf8"));
const save = (n) => sql("select save_review(11," + n + ",'Cook','Nice')");
await sql("set role anon");
await assert.rejects(save(4));
for (let i of [1, 2]) {
  const id = "00000000-0000-0000-0000-00000000000" + i;
  await sql(
    `reset role; insert into auth.users values ('${id}','test${i}',null);set app.uid='${id}';set role authenticated`,
  );
  await assert.rejects(save(4));
  await sql(
    "reset role;update auth.users set email_confirmed_at=now();set role authenticated",
  );
  await assert.rejects(save(6));
  await save(1);
  await save(i + 2);
}
assert.equal(
  (await pg.query("select sum(stars) as s from pantry_reviews()")).rows[0].s,
  7,
);
await sql("select remove_review(11);set role anon");
assert.equal((await pg.query("select * from pantry_reviews()")).rows.length, 1);
await assert.rejects(sql("select * from pantry_private.reviews"));
console.log("Review tests passed");
await pg.close();
