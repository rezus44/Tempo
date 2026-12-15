// Only convert complete phrases. Ambiguous values stay invalid for SQL.
function words(s) {
  return s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/’/g, "'").trim().replace(/\.$/, "").replace(/\s+/g, " ");
}

const numbers = new Map("zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize".split(" ").map((word,i)=>[word,i]));
numbers.set("une", 1);
for (const [word,n] of Object.entries({
  "dix sept":17, "dix huit":18, "dix neuf":19, vingt:20, "vingt et un":21,
  "vingt deux":22, "vingt trois":23, "vingt quatre":24, "vingt cinq":25,
  trente:30, "trente cinq":35, quarante:40, "quarante cinq":45,
  cinquante:50, "cinquante cinq":55, soixante:60
})) numbers.set(word,n);

function count(s) {
  return /^\d{1,4}$/.test(s) ? Number(s) : numbers.get(s.replace(/(?<=[a-z])-(?=[a-z])/g," "));
}

export function minutes(value) {
  if (typeof value !== "string") return value;
  const s = words(value);
  if (/^(?:(?:une|1) )?demi[ -]heure$/.test(s)) return 30;
  if (/^(?:un|1) quart d'heure$/.test(s)) return 15;
  if (/^(?:trois|3) quarts? d'heure$/.test(s)) return 45;
  const match = /^([a-z0-9 -]+?) *(?:heures?|h) *(.*)$/.exec(s);
  if (!match) return count(s.replace(/ *(?:minutes?|min)$/, "")) ?? value;
  const hours = count(match[1]);
  const rest = match[2].replace(/^et /,"");
  const extra = rest === "" ? 0 : /^demie?$/.test(rest) ? 30 :
    /^(?:un )?quart$/.test(rest) ? 15 : count(rest.replace(/ *(?:minutes?|min)$/, ""));
  return hours <= 24 && extra < 60 ? hours * 60 + extra : value;
}

const months = "janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre".split(" ");
const pad = s => String(s).padStart(2,"0");

function date(value, optional = false) {
  if (typeof value !== "string") return optional && value === null ? "" : value;
  const s = words(value);
  if (optional && /^(aucune?|non|sans echeance|pas d'echeance)$/.test(s)) return "";
  const french = /^(?:le )?(\d{1,2}) (\w+) (\d{4})$/.exec(s);
  if (french && months.includes(french[2]))
    return french[3]+"-"+pad(months.indexOf(french[2])+1)+"-"+pad(french[1]);
  const numeric = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (numeric) return numeric[3]+"-"+pad(numeric[2])+"-"+pad(numeric[1]);
  return value.trim();
}

export function normalize(task, now = new Date()) {
  task.duration = minutes(task.duration);
  task.date = date(task.date);
  if (Object.hasOwn(task,"dueDate")) task.dueDate = deadline(task.dueDate,now);
  if (typeof task.start === "string") {
    const time = /^(\d{1,2})\s*[:h]\s*(\d{2})$/i.exec(task.start.trim());
    if (time) task.start = pad(time[1])+":"+time[2];
  }
}

// Relative deadlines refer to the day of dictation in metropolitan France.
// Do calendar arithmetic on UTC dates to avoid daylight-saving shifts.
const paris = new Intl.DateTimeFormat("sv-SE", {
  timeZone:"Europe/Paris", year:"numeric", month:"2-digit", day:"2-digit"
});
const days = "dimanche lundi mardi mercredi jeudi vendredi samedi".split(" ");
const offsets = new Map([["aujourd'hui",0],["demain",1],["apres-demain",2],["apres demain",2]]);

function deadline(value, now) {
  if (typeof value !== "string") return date(value,true);
  const s = words(value).replace(/^le /,"").replace(/^1er /,"1 ");
  const today = paris.format(now);
  const day = new Date(today+"T00:00:00Z");
  const weekday = days.indexOf(s.replace(/ prochain$/,""));
  if (weekday >= 0 || offsets.has(s)) {
    const delta = weekday >= 0 ? (weekday-day.getUTCDay()+7)%7 || 7 : offsets.get(s);
    day.setUTCDate(day.getUTCDate()+delta);
    return day.toISOString().slice(0,10);
  }
  const short = /^(\d{1,2})(?:\/(\d{1,2})| ([a-z]+))$/.exec(s);
  if (short && (short[2] || months.includes(short[3]))) {
    const suffix = "-"+pad(short[2] || months.indexOf(short[3])+1)+"-"+pad(short[1]);
    let year = day.getUTCFullYear();
    if (year+suffix < today) year++;
    return year+suffix; // SQL checks leap years and invalid dates.
  }
  return date(s,true);
}
