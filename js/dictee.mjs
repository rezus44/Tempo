import { parsePhrase, fold, day, time } from "./phrase.mjs";
const preview = $("voicePreview");
// Match the agreed calendar without putting its address in the public repository.
const defaultDigest = "35c035e6448cd127f1dc747daac8c7c6570b271cc57e6454979e40b47efcbb51";
async function digest(s) {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, "0")).join("");
}
const taskCategory = { id: "tempo-taches", name: "Tâches", color: "#5472AF", googleColorId: "9" };
function defaults() {
  const find = (name) => categories.find((c) => fold(c.name) === name)?.id;
  return {
    enabled: true,
    task: find("taches") || taskCategory.id,
    event: find("personnel") || "pers",
    taskMin: 30,
    eventMin: 30,
    agenda: "",
    ...notificationSettings()?.siri,
  };
}
function options(el, choices, value, empty = "Choisir…") {
  el.replaceChildren(new Option(empty, ""));
  for (const c of choices) el.add(new Option(c.name, c.id));
  el.value = value;
  if (el.selectedIndex < 0) el.value = "";
}
function types() {
  return categories.some((c) => c.id === taskCategory.id || fold(c.name) === "taches")
    ? categories
    : [...categories, taskCategory];
}
function match(choices, text) {
  const matches = choices.filter((c) =>
    [c.id, c.name].some((v) => v && fold(v.trim()) === fold(text.trim())),
  );
  return matches.length === 1 ? matches[0].id : "";
}
let agendas = [],
  draft,
  working = false,
  agendaRevision = 0;
function agendaFields() {
  const pref = defaults();
  const selector = $("voiceAgenda");
  const value = selector.dataset.edited ? selector.value : pref.agenda;
  const list = [...agendas];
  if (value && !list.some((c) => c.id === value))
    list.push({ id: value, name: "Indisponible · " + value });
  options(
    selector,
    list,
    value,
    agendas.find((c) => c.standard)?.name || "Agenda par défaut · connexion Google requise",
  );
  if (!draft || draft.task) return;
  const explicit = draft.fields.calendar;
  const target =
    draft.manual ??
    (explicit ? match(agendas, explicit) : pref.agenda || agendas.find((c) => c.standard)?.id);
  options($("vCalendar"), agendas, target, "Choisir un agenda modifiable");
  if (!working)
    $("vNotice").textContent = [
      ...draft.fields.warnings,
      ...(!$("vCalendar").value
        ? ["Vérifiez la connexion Google et choisissez un agenda modifiable."]
        : []),
    ].join(" · ");
}
async function refreshAgendas() {
  const revision = ++agendaRevision;
  const list = await Promise.all(
    googleCalendars
      .filter((c) => ["writer", "owner"].includes(c.accessRole))
      .map(async (c) => ({
        id: c.id,
        name: c.summary || c.id,
        standard: (await digest(c.id.toLowerCase())) === defaultDigest,
      })),
  );
  if (revision !== agendaRevision) return;
  agendas = list;
  agendaFields();
}
window.addEventListener("tempo-agendas", refreshAgendas);
$("voiceAgenda").onchange = () => {
  $("voiceAgenda").dataset.edited = "1";
};
$("vCalendar").onchange = () => {
  if (draft) draft.manual = $("vCalendar").value;
};
window.addEventListener("tempo-voice-settings", () => {
  const p = defaults();
  $("voiceOn").checked = p.enabled;
  $("voiceTaskMin").value = p.taskMin;
  $("voiceEventMin").value = p.eventMin;
  options($("voiceTask"), types(), p.task);
  options($("voiceEvent"), types(), p.event);
  delete $("voiceAgenda").dataset.edited;
  $("voiceStatus").textContent = "";
  agendaFields();
});
$("voicePrefs").onsubmit = (e) => {
  e.preventDefault();
  const prefs = {
    enabled: $("voiceOn").checked,
    task: $("voiceTask").value,
    event: $("voiceEvent").value,
    taskMin: +$("voiceTaskMin").value,
    eventMin: +$("voiceEventMin").value,
    agenda: $("voiceAgenda").value,
  };
  writeChanged(NOTIFY_SETTINGS_KEY, { ...notificationSettings(), siri: prefs });
  window.tempoCloudSettingsChanged?.();
  $("voiceStatus").textContent =
    "Réglages enregistrés sur cet appareil. Vérifiez la synchronisation Tempo pour les autres appareils.";
  if (!prefs.enabled) {
    waiting = null;
    draft = null;
    preview.close();
  }
};
function startDate() {
  return new Date($("vDate").value + "T" + $("vStart").value);
}
function updateEnd() {
  const end = new Date(+startDate() + 60000 * Number($("vMinutes").value));
  const valid = Number.isFinite(+end) && $("vMinutes").value;
  $("vEndDate").value = valid ? day(end) : "";
  $("vEnd").value = valid ? time(end) : "";
}
function updateDuration() {
  const end = new Date($("vEndDate").value + "T" + $("vEnd").value);
  $("vMinutes").value = Number.isFinite(end - startDate()) ? (end - startDate()) / 60000 : "";
}
for (const id of ["vDate", "vStart", "vMinutes"]) $(id).oninput = updateEnd;
for (const id of ["vEndDate", "vEnd"]) $(id).oninput = updateDuration;
let waiting;
function receive() {
  const incoming = window.takeDictation();
  if (incoming) waiting = { ...incoming, received: new Date() };
  if (!waiting || !storageReady || preview.open) return;
  if (!window.tempoVoiceReady) {
    openSettings("cloud");
    return;
  }
  const { text, task, error, received } = waiting;
  waiting = null;
  const p = defaults();
  if (error || !p.enabled) {
    openSettings("siri");
    $("voiceStatus").textContent = error ? "Dictée vide ou invalide." : "Dictée désactivée.";
    return;
  }
  const fields = parsePhrase(text, received, task ? p.taskMin : p.eventMin);
  draft = { task, fields };
  $("voiceHeading").textContent = task ? "Nouvelle tâche" : "Nouveau rendez-vous";
  $("voicePhrase").textContent = text;
  $("vTitle").value = fields.title;
  $("vDate").value = fields.date;
  $("vStart").value = fields.start;
  $("vMinutes").value = fields.duration;
  updateEnd();
  $("vPlace").value = fields.location;
  $("vDeadline").hidden = !task;
  $("vDue").value = task ? fields.dueDate : "";
  options(
    $("vCategory"),
    types(),
    fields.category ? match(types(), fields.category) : task ? p.task : p.event,
  );
  if (!$("vCategory").value) fields.warnings.push("Choisissez une typologie");
  if (task) {
    options($("vCalendar"), [{ name: "Tâches internes Tempo", id: "internal" }], "internal");
    if (fields.calendar)
      fields.warnings.push(
        "Les tâches restent dans Tempo. Pour Google, utilisez le raccourci rendez-vous.",
      );
  } else if (fields.dueDate) fields.warnings.push("Échéance réservée aux tâches");
  $("vNotice").textContent = fields.warnings.join(" · ");
  agendaFields();
  preview.showModal();
}
window.addEventListener("tempo-dictation", receive);
window.addEventListener("tempo-connected", () => {
  if (waiting) closeSettings();
  receive();
});
window.addEventListener("tempo-disconnected", () => {
  if (waiting) openSettings("cloud");
});
$("vCancel").onclick = () => preview.close();
preview.oncancel = (e) => {
  if (working) e.preventDefault();
};
preview.onclose = () => {
  if (preview.open) return;
  draft = null;
  $("voiceForm").reset();
  $("voicePhrase").textContent = "";
  $("vNotice").textContent = "";
  receive();
};
$("voiceForm").onsubmit = async (e) => {
  e.preventDefault();
  if (working || !draft) return;
  const { task } = draft;
  const calendar = $("vCalendar").value;
  const item = {
    title: $("vTitle").value.trim(),
    date: $("vDate").value,
    start: $("vStart").value,
    duration: +$("vMinutes").value,
    location: $("vPlace").value.trim(),
    category: $("vCategory").value,
    dueDate: task ? $("vDue").value : "",
    destination: task ? "internal" : "google-personal",
    priority: "Normale",
    notes: "",
    completed: false,
    reminder: 0,
    photo: "",
  };
  const controls = Array.from(e.target.elements);
  working = true;
  controls.forEach((c) => (c.disabled = true));
  $("vNotice").textContent = "Vérification en cours…";
  try {
    const when = startDate();
    if (!item.title || day(when) !== item.date || time(when) !== item.start)
      throw Error("Titre ou horaire invalide.");
    if (!defaults().enabled) throw Error("Dictée désactivée.");
    const uid = await window.voiceUser();
    // Deterministic UUIDv8 works with both UUID and text item_id columns.
    const hash = await digest(JSON.stringify([uid, calendar, fold(item.title), item.date, item.start]));
    item.id = [
      hash.slice(0, 8),
      hash.slice(8, 12),
      "8" + hash.slice(13, 16),
      "a" + hash.slice(17, 20),
      hash.slice(20, 32),
    ].join("-");
    if (
      items.some(
        (i) =>
          i.id === item.id ||
          (i.date === item.date &&
            i.start === item.start &&
            fold(i.title.trim()) === fold(item.title) &&
            (task ? i.destination === "internal" : googleLinks?.[i.id]?.calendarId === calendar)),
      )
    )
      throw Error("Cet élément existe déjà dans le planning.");
    if (!categories.some((c) => c.id === item.category)) {
      if (item.category !== taskCategory.id) throw Error("Typologie indisponible.");
      categories.push({ ...taskCategory });
      persistCategories();
    }
    if (task) await window.insertVoiceTask(item, uid);
    else {
      await saveGoogleEvent(item, calendar);
      items.push(item);
      persist();
    }
    selected = parseDate(item.date);
    weekStart = startMonday(selected);
    render();
    preview.close();
  } catch (err) {
    $("vNotice").textContent = err.message;
  } finally {
    working = false;
    controls.forEach((c) => (c.disabled = false));
  }
};
window.voiceDefaultCalendar = async () => {
  const prefs = defaults();
  if (!prefs.enabled) return "";
  if (prefs.agenda) return prefs.agenda;
  await refreshAgendas();
  return agendas.find((c) => c.standard)?.id;
};
refreshAgendas();
receive();
