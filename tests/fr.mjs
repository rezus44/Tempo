import assert from "node:assert/strict";
import {minutes,normalize} from "../supabase/functions/siri-task/fr.mjs";
for (const [voice,n] of Object.entries({
  "30 minutes":30,"Une demi-heure.":30,"une heure":60,"Une heure et demie":90,
  "1 h 30":90,"1h30min":90,"un quart d’heure":15,"trois quarts d'heure":45,
  "deux heures quinze":135,"vingt-cinq minutes":25,"1 heure et quart":75,
  "30":30,"24 h":1440
})) assert.equal(minutes(voice),n,voice);
for (const bad of ["-30","30 secondes","1h60","30 ou 45","1,5","1 heure demain","trente-deux"]) {
  assert.equal(minutes(bad),bad);
}
for (const dueDate of ["Aucune.","non","sans échéance","",null]) {
  const task={duration:"30 min",date:" 3 février 2028 ",start:"9:05",dueDate};
  normalize(task);
  assert.deepEqual(task,{duration:30,date:"2028-02-03",start:"09:05",dueDate:""});
}
console.log("OK français");
for (const [voice,expected] of Object.entries({
  "Aujourd’hui":"2026-12-31","demain":"2027-01-01","Après-demain.":"2027-01-02",
  "vendredi prochain":"2027-01-01","jeudi":"2027-01-07","le 25 décembre":"2027-12-25",
  "31/12":"2026-12-31","le 1er janvier":"2027-01-01","le 15 février 2028":"2028-02-15"
})) {
  const task={dueDate:voice};
  normalize(task,new Date("2026-12-30T23:30:00Z"));
  assert.equal(task.dueDate,expected,voice);
}
