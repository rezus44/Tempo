import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create table tempo_settings(user_id uuid primary key,data jsonb);
create table tempo_items(user_id uuid,item_id text,data jsonb,deleted boolean,updated_at timestamptz,primary key(user_id,item_id));
insert into auth.users values(gen_random_uuid());
insert into tempo_settings select id,'{"categories":[{"name":"Personnel","id":"pers"}]}' from auth.users;
`);
await db.exec(await readFile(new URL("../supabase/siri.sql",import.meta.url),"utf8"));
import { report } from "../supabase/functions/tempo-bilan/report.mjs";
await db.exec("create role service_role");
await db.exec(await readFile(new URL("../supabase/bilan.sql",import.meta.url),"utf8"));
const token = "b".repeat(64);
await db.exec(`insert into tempo_siri.readers(owner_id,fingerprint)
 select id,sha256(convert_to(repeat('b',64),'UTF8')) from auth.users;
 set role anon;`);
async function call(secret=token,method="GET") {
  return report(new Request("https://example.test",{method,headers:{"x-tempo-token":secret}}),"https://example.test","anon",async (_,options)=>{
    await db.query("select set_config('request.headers',$1,false)",[JSON.stringify({"x-tempo-token":options.headers["x-tempo-token"]})]);
    return Response.json((await db.query("select public.tempo_bilan() result")).rows[0].result);
  });
}
assert.equal((await call("c".repeat(64))).status,401);
assert.equal((await call(token,"POST")).status,405);
assert.match(await (await call()).text(),/terminées/);
assert.equal((await db.query("select public.siri_create_task('{}') result")).rows[0].result,"unauthorized");
await assert.rejects(db.query("select * from tempo_siri.readers"),/permission denied/);
await db.exec(`reset role;
insert into tempo_items
select user_id,title,jsonb_build_object('title',title,'destination',dest,'dueDate',due,
 'priority',priority,'completed',done,'notes','private'),deleted,now()
from tempo_settings cross join (values
 ('Retard','internal','2001-01-01','Normale',false,false),
 ('B','internal','','Haute',false,false),
 ('A','internal','','Basse',false,false),
 ('Jour','internal',to_char(now() at time zone 'Europe/Paris','YYYY-MM-DD'),'Normale',false,false),
 ('hidden','internal','','Normale',true,false),
 ('removed','internal','','Normale',false,true),
 ('calendar','google-work','','Normale',false,false)
) x(title,dest,due,priority,done,deleted);
insert into tempo_items values(gen_random_uuid(),'other','{"destination":"internal","title":"other"}',false,now());
set role anon;`);
const response=await call();
assert.equal(response.status,200);
assert.match(response.headers.get("cache-control"),/no-store/);
assert.match(await response.text(),/^🔴 En retard \(1\)\n• Retard \(01\/01\/2001\)\n\n🟠 En cours \(3\)\n• Jour \([0-9/]+\)\n• B\n• A$/);
await db.exec("reset role; update tempo_siri.readers set revoked_at=now(); set role anon");
assert.equal((await call()).status,401);
await db.close();
console.log("OK bilan");
