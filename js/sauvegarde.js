function download(name, blob) {
  let a = document.createElement("a"),
    u = URL.createObjectURL(blob);
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function snapshot() {
  if (!storageReady || !googleLinks) throw Error("Sauvegarde suspendue, données locales illisibles.");
  return { version: 4, items, categories, filters, googleLinks };
}
function backup() {
  try {
    download(
      "tempo-sauvegarde-" + localDate(new Date()) + ".json",
      new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" }),
    );
  } catch (e) {
    alert(e.message);
  }
}
function planImport(o) {
  const local = snapshot();
  if (
    ![3, 4].includes(o?.version) ||
    !validList(o.items, validItem) ||
    !validList(o.categories, validCategory) ||
    (o.version === 4 &&
      (!isRecord(o.googleLinks) ||
        !Object.values(o.googleLinks).every(validLink) ||
        !isRecord(o.filters)))
  )
    throw Error("Sauvegarde invalide ou incompatible.");
  const next = {
    ...local,
    items: [...items],
    categories: [...categories],
    googleLinks: { ...googleLinks },
    filters: { ...filters },
  };
  for (const c of o.categories) if (!categories.some((x) => x.id === c.id)) next.categories.push(c);
  if (o.version === 4)
    for (const [k, v] of Object.entries(o.filters))
      if (Object.hasOwn(names, k) && typeof v === "boolean" && !Object.hasOwn(filters, k))
        next.filters[k] = v;
  const ids = new Set(items.map((i) => i.id));
  const key = (l) => JSON.stringify([l.calendarId, l.eventId]);
  const events = new Set(Object.values(googleLinks).map(key));
  let unlinked = 0;
  for (const i of o.items) {
    if (ids.has(i.id)) continue;
    if (i.destination.startsWith("google")) {
      const link = o.version === 4 && o.googleLinks[i.id];
      if (!link) {
        unlinked++;
        continue;
      }
      if (events.has(key(link)) || googleLinks[i.id]) continue;
      events.add(key(link));
      next.googleLinks[i.id] = link;
    }
    next.items.push({ ...i, category: migrateCategory(i) });
  }
  return { next, unlinked };
}
function applyImport(next) {
  const entries = [
    [CKEY, next.categories],
    [FKEY, next.filters],
    [G_MAP_KEY, next.googleLinks],
    [KEY, next.items],
  ];
  const previous = entries.map(([key]) => [key, localStorage.getItem(key)]);
  try {
    for (const [key, value] of entries) writeChanged(key, value);
  } catch {
    for (const [key, value] of previous.reverse())
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    throw Error("Stockage insuffisant. Import annulé.");
  }
  ({ items, categories, filters, googleLinks } = next);
  persist();
  render();
}
async function restore(e) {
  try {
    const file = e.target.files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    const { next, unlinked } = planImport(data);
    const count = next.items.length - items.length;
    if (
      !confirm(
        "Fusionner cette sauvegarde de confiance ? " +
          count +
          " ajout(s), " +
          (data.items.length - count) +
          " ignoré(s), dont " +
          unlinked +
          " événement(s) Google sans lien. Les données existantes sont conservées.",
      )
    )
      return;
    applyImport(next);
  } catch (error) {
    alert("Import impossible. " + error.message);
  } finally {
    e.target.value = "";
  }
}
function exportICS() {
  let i = items.find((x) => x.id === $("itemId").value);
  if (!i) return;
  let start = new Date(i.date + "T" + i.start + ":00"),
    end = new Date(start.getTime() + i.duration * 60000),
    stamp = (d) =>
      d
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, "");
  let esc = (s) =>
    String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  let ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Tempo//FR\r\nBEGIN:VEVENT\r\nUID:${i.id}@tempo.local\r\nDTSTAMP:${stamp(new Date())}\r\nDTSTART:${stamp(start)}\r\nDTEND:${stamp(end)}\r\nSUMMARY:${esc(i.title)}\r\nDESCRIPTION:${esc(i.notes)}\r\n${i.location ? `LOCATION:${esc(i.location)}\r\n` : ""}END:VEVENT\r\nEND:VCALENDAR\r\n`;
  download("tempo-evenement.ics", new Blob([ics], { type: "text/calendar;charset=utf-8" }));
}
function reminders() {
  let now = Date.now();
  for (let i of items) {
    if (!i.reminder) continue;
    let t = new Date(i.date + "T" + i.start + ":00").getTime() - i.reminder * 60000;
    if (now >= t && now < t + 60000 && !sessionStorage.getItem("rem-" + i.id)) {
      sessionStorage.setItem("rem-" + i.id, "1");
      alert("Rappel : " + i.title);
    }
  }
}
