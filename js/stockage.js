let items = [],
  filters = {},
  view = "day",
  selected = new Date(),
  weekStart = startMonday(new Date()),
  editingPhoto = "";
const $ = (id) => document.getElementById(id);
const localDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseDate = (s) => new Date(s + "T12:00:00");
const addDays = (d, n) => {
  let x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const fmt = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
function startMonday(d) {
  let x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function validId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_:-]+$/.test(id) && !(id in Object.prototype);
}
function validCategory(c) {
  return (
    validId(c?.id) && typeof c.name === "string" && c.name.trim() && /^#[0-9a-f]{6}$/i.test(c.color)
  );
}
function validItem(i) {
  return (
    validId(i?.id) &&
    typeof i.title === "string" &&
    (!i.dueDate || (typeof i.dueDate === "string" && localDate(parseDate(i.dueDate)) === i.dueDate)) &&
    (!i.photo || (typeof i.photo === "string" && i.photo.startsWith("data:image/"))) &&
    Object.hasOwn(names, i.destination) &&
    typeof i.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(i.date) &&
    localDate(parseDate(i.date)) === i.date &&
    typeof i.start === "string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(i.start) &&
    Number.isFinite(Number(i.duration)) &&
    (typeof i.duration === "number" || typeof i.duration === "string")
  );
}
function validList(list, validate) {
  return (
    Array.isArray(list) && list.every(validate) && new Set(list.map((x) => x.id)).size === list.length
  );
}
function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function writeChanged(key, value) {
  const data = JSON.stringify(value);
  if (localStorage.getItem(key) !== data) localStorage.setItem(key, data);
}
let storageReady = false;
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    const cats = JSON.parse(localStorage.getItem(CKEY) ?? "null");
    if (
      !validList(saved, validItem) ||
      (cats !== null && (!validList(cats, validCategory) || !cats.length))
    )
      throw Error();
    if (cats) categories = cats;
    items = saved.map((i) => ({ ...i, category: migrateCategory(i) }));
    storageReady = true;
  } catch {
    document.body.inert = true;
    document.body.prepend(
      document.createTextNode("Stockage bloqué. Données locales illisibles, synchronisation suspendue."),
    );
    alert(
      "Données locales illisibles. Synchronisation suspendue. Conservez les données du navigateur pour récupération.",
    );
    return;
  }
  try {
    const value = JSON.parse(localStorage.getItem(FKEY) ?? "{}");
    if (isRecord(value)) filters = value;
  } catch {
    filters = {};
  }
}
function persist(removedId) {
  if (!storageReady) return;
  try {
    writeChanged(KEY, items);
    window.tempoCloudChanged?.(removedId);
  } catch {
    alert("Enregistrement incomplet. Vérifiez le stockage et exportez une sauvegarde.");
  }
}
function escapeHTML(s) {
  return String(s || "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
