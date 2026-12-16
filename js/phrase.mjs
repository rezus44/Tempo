import { minutes } from "../supabase/functions/siri-task/fr.mjs";
export const fold = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/’/g, "'");
const days = "dimanche lundi mardi mercredi jeudi vendredi samedi".split(" ");
const months =
  "janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre".split(" ");
const pad = (n) => String(n).padStart(2, "0");
export const day = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const time = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
const datePattern =
  "(?:aujourd'hui|apres[- ]demain|demain|(?:" +
  days.join("|") +
  ")(?: prochain)?|(?:le )?[0-9]{1,2}(?:/[0-9]{1,2}(?:/[0-9]{4})?| (?:" +
  months.join("|") +
  ")(?: [0-9]{4})?))";
const count =
  "(?:[0-9]{1,3}|dix[- ](?:sept|huit|neuf)|vingt[- ](?:et[- ]un|deux|trois)|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante)";
const clock =
  "(?:midi|minuit|[0-9]{1,2}:[0-9]{2}|" +
  count +
  " *(?:heures?|h)(?: *(?:et (?:demie?|quart)|" +
  count +
  "(?: *minutes?)?))?)";
const duration =
  "(?:(?:une |1 )?demi[- ]heure|un quart d'heure|" + clock + "|" + count + " *(?:minutes?|min))";
function dateOf(s, now) {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  const index = days.indexOf(s.split(" ")[0]);
  if (index >= 0) d.setDate(d.getDate() + ((index - d.getDay() + 7) % 7 || 7));
  else if (s.includes("demain")) d.setDate(d.getDate() + (s === "demain" ? 1 : 2));
  else if (s !== "aujourd'hui") {
    const [n, m, y] = s.replace(/^le /, "").split(/[ /]/);
    const month = Number(m) || months.indexOf(m) + 1;
    const year =
      Number(y) ||
      d.getFullYear() +
        Number(month < d.getMonth() + 1 || (month === d.getMonth() + 1 && +n < d.getDate()));
    d.setFullYear(year, month - 1, +n);
    if (d.getDate() !== +n || d.getMonth() + 1 !== month) return "";
  }
  return day(d);
}
function hour(s) {
  if (s === "midi") return "12:00";
  if (s === "minuit") return "00:00";
  const n = minutes(s.replace(":", "h"));
  return Number.isInteger(n) && n >= 0 && n < 1440 ? pad(Math.floor(n / 60)) + ":" + pad(n % 60) : "";
}
export function parsePhrase(input, now = new Date(), defaultDuration = 30) {
  let text = input
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
  if (text.length > 1000) throw Error("Phrase trop longue");
  const result = {
    date: day(now),
    start: time(now),
    duration: defaultDuration,
    dueDate: "",
    location: "",
    category: "",
    calendar: "",
    warnings: [],
  };
  function take(pattern, fn) {
    const match = new RegExp("(?<![a-z0-9])" + pattern + "(?![a-z0-9])").exec(fold(text));
    if (!match) return false;
    const a = match.index,
      b = a + match[0].length;
    fn(match, text.slice(a, b));
    text = text.slice(0, a) + " ".repeat(b - a) + text.slice(b);
    return true;
  }
  const stop =
    "(?=,|;|$| +(?:typologie|categorie|agenda|calendrier|echeance|pendant|dans|a |de " +
    clock +
    "|" +
    datePattern +
    "))";
  take("(?:date d'|avec (?:une )?|pour )?echeance *:? *(" + datePattern + ")", (m) => {
    result.dueDate = dateOf(m[1], now);
    if (!result.dueDate) result.warnings.push("Échéance invalide");
  });
  for (const [key, label] of [
    ["category", "typologie|categorie"],
    ["calendar", "agenda|calendrier"],
  ]) {
    take(
      "(?:(?:sur|dans) (?:l'|le )?)?(?:" + label + ") *:? +(.+?)" + stop,
      (m, raw) => (result[key] = raw.slice(-m[1].length).trim()),
    );
  }
  take("(?:ce matin|ce soir|cet apres[- ]midi)", () => {
    result.date = day(now);
  });
  const relative = take("dans (" + duration + ")", (m) => {
    const n = minutes(m[1]);
    if (!Number.isInteger(n)) return result.warnings.push("Délai à préciser");
    const d = new Date(+now + n * 60000);
    result.date = day(d);
    result.start = time(d);
  });
  const timed = take(
    "(?:pendant|duree(?: de)?) +(" + duration + ")",
    (m) => (result.duration = minutes(m[1])),
  );
  let end, endDay;
  const range = take(
    "(?:de |a |du )?(" + clock + ") +(?:a|jusqu'a|au) +(?:(" + datePattern + ") +a +)?(" + clock + ")",
    (m) => {
      result.start = hour(m[1]);
      endDay = m[2];
      end = hour(m[3]);
    },
  );
  const hasDate = take("(?:pour |du )?(" + datePattern + ")", (m) => (result.date = dateOf(m[1], now)));
  const hasTime = range || take("(?:a |vers )?(" + clock + ")", (m) => (result.start = hour(m[1])));
  if (!relative && (!hasDate || !hasTime)) result.warnings.push("Vérifiez la date et l’heure proposées");
  if (range) {
    const begin = new Date(result.date + "T" + result.start);
    const finish = new Date((endDay ? dateOf(endDay, now) : result.date) + "T" + end);
    if (!endDay && finish < begin) finish.setDate(finish.getDate() + 1);
    result.duration = (finish - begin) / 60000;
    if (timed) result.warnings.push("Plage horaire prioritaire sur la durée");
  }
  if (!Number.isInteger(result.duration) || result.duration < 5 || result.duration > 1440) {
    result.duration = "";
    result.warnings.push("Durée attendue entre 5 minutes et 24 h");
  }
  if (!result.date || !result.start) result.warnings.push("Date ou heure invalide");
  const loc = (m, raw) =>
    (result.location = raw
      .slice(-m[1].length)
      .replace(/[,; ]+$/, "")
      .trim());
  if (!take("(?:lieu|adresse) *:? +(.+)$", loc)) {
    // Keep an infinitive in the title ("penser à appeler", "dossier à envoyer").
    take("(?:a|au) +(?!(?:[a-z]+(?:er|ir|re)) +)([^;]+)$", loc);
  }
  if (/echeance/.test(fold(text))) result.warnings.push("Échéance à préciser");
  result.title = text
    .replace(/[,; ]+$/, "")
    .replace(/^[,; ]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return result;
}
