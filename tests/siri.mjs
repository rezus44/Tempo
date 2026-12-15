import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { handle } from "../supabase/functions/siri-task/handler.mjs";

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
const token = "b".repeat(64);
await db.exec(`insert into tempo_siri.devices(owner_id,fingerprint)
 select id,sha256(convert_to(repeat('b',64),'UTF8')) from auth.users;
 set role anon;`);
const task = {requestId:"20261214095512345",title:"Appeler Léa",date:"2028-02-29",
  start:"09:30",duration:30,category:"personnel",confirmed:true,dueDate:"2028-03-01"};
async function rpc(input, secret=token) {
  await db.query("select set_config('request.headers',$1,false)",[JSON.stringify({"x-tempo-token":secret})]);
  return (await db.query("select public.siri_create_task($1::jsonb) result",[JSON.stringify(input)])).rows[0].result;
}
async function result(input, secret=token, send=async (_,options)=>{
  assert.equal(options.headers.apikey,"anon");
  return Response.json(await rpc(JSON.parse(options.body).task,options.headers["x-tempo-token"]));
}) {
  const request = new Request("https://example.test",{method:"POST",headers:{"x-tempo-token":secret},body:JSON.stringify(input)});
  return (await handle(request,"https://example.test","anon",send)).json();
}
async function call(...args) {
  return (await result(...args)).code;
}
for (const [field,value] of Object.entries({requestId:"short",title:"",date:"2027-02-29",start:"2 pm",duration:"30 secondes",category:null,dueDate:"31/12/26"})) {
  const response = await result({...task,[field]:value});
  assert.equal(response.code,"invalid");
  assert.ok(response.message.includes(field));
}
await assert.rejects(db.query("select * from tempo_siri.devices"), /permission denied/);
assert.equal(await call(task,"bad"),"unauthorized");
assert.equal(await call(task,"c".repeat(64)),"unauthorized");
assert.equal(await rpc({...task,confirmed:false}),"unconfirmed");
assert.equal(await call({...task,confirmed:"true"}),"unconfirmed");
for (const patch of [{date:"2027-02-29"},{dueDate:"2026-04-31"},{duration:7},{duration:0},
  {start:"24:00"},{title:null},{title:" "},{category:undefined},{destination:"google-work"},{user_id:"fake"}])
  assert.equal(await call({...task,...patch}),"invalid");
assert.equal(await call({...task,category:"Autre"}),"category");
assert.equal(await call(task,token,()=>{throw Error()}),"unavailable");
assert.equal(await call(task),"created");
for (const duration of ["30 minutes","trente minutes","une demi-heure","30 min"]) {
  assert.equal(await call({...task,date:"29/02/2028",start:"9 h 30",dueDate:"le 1 mars 2028",duration}),"duplicate");
}
assert.equal(await call(task),"duplicate");
assert.equal(await call({...task,duration:"030"}),"duplicate");
assert.equal(await call({...task,requestId:task.requestId+"3",dueDate:null,duration:"30"},token,async (_,options)=>{
  const t=JSON.parse(options.body).task;
  return Response.json(t.dueDate==="" && t.duration===30 ? "duplicate" : "invalid");
}),"duplicate");
assert.equal(await call({...task,title:"Autre"}),"conflict");
await db.exec("reset role");
const {rows} = await db.query("select tempo_items.* from tempo_items join tempo_settings using(user_id)");
assert.equal(rows.length,1);
assert.equal(rows[0].data.id,rows[0].item_id);
assert.equal(rows[0].data.destination,"internal");
assert.equal(rows[0].data.category,"pers");
assert.equal(rows[0].data.dueDate,task.dueDate);
await db.exec("update tempo_items set deleted=true; set role anon");
assert.equal(await call(task),"duplicate");
assert.equal(await call({...task,duration:"030"}),"duplicate");
assert.equal(await call({...task,requestId:task.requestId+"3",dueDate:null,duration:"30"},token,async (_,options)=>{
  const t=JSON.parse(options.body).task;
  return Response.json(t.dueDate==="" && t.duration===30 ? "duplicate" : "invalid");
}),"duplicate");
assert.equal(await call({...task,requestId:task.requestId+"2",dueDate:undefined}),"created");
const phone={...task,requestId:"a".repeat(64)};
for (const dueDate of ["31/02/2028","inconnue"])
  assert.equal(await call({...phone,dueDate}),"invalid");
const saved=await result({...phone,dueDate:"le 15 février 2028"});
assert.equal(saved.code,"created");
assert.match(saved.message,/15\/02\/2028/);
assert.equal(await call({...phone,dueDate:"15/02/2028"}),"duplicate");
const simple = {...phone,requestId:"c".repeat(64)};
delete simple.dueDate;
assert.deepEqual(await result(simple),{code:"created",message:"Tâche créée dans Tempo."});
assert.equal(await call(simple),"duplicate");
await db.exec("reset role");
assert.equal((await db.query("select count(*)::int n from tempo_items where data->>'dueDate'='2028-02-15'")).rows[0].n,1);
await db.exec("reset role; update tempo_siri.devices set revoked_at=now(); set role anon");
assert.equal(await call(task),"unauthorized");
await db.exec("reset role");
await db.close();
console.log("OK Siri");
