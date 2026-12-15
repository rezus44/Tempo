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
