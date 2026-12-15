function updateLocationDirections() {
  const address = $("itemLocation").value.trim();
  const link = $("locationDirections");
  link.hidden = !address;
  if (address)
    link.href =
      "https://www.google.com/maps/dir/?" + new URLSearchParams({ api: "1", destination: address });
  else link.removeAttribute("href");
}
$("itemLocation").addEventListener("input", updateLocationDirections);
function openEditor(id) {
  $("editForm").reset();
  editingPhoto = "";
  $("photoPreview").innerHTML = "";
  let i = items.find((x) => x.id === id);
  $("itemId").value = i?.id || "";
  $("modalTitle").textContent = i ? "Modifier un élément" : "Nouvel élément";
  $("deleteBtn").hidden = !i;
  $("icsBtn").hidden = !i || i.destination === "internal";
  $("date").value = i?.date || localDate(selected);
  $("start").value = i?.start || "09:00";
  $("title").value = i?.title || "";
  $("destination").value = i?.destination || "internal";
  $("category").value = i?.category || "pers";
  $("duration").value = i?.duration || 30;
  $("priority").value = i?.priority || "Normale";
  $("notes").value = i?.notes || "";
  $("itemLocation").value = i?.location || "";
  updateLocationDirections();
  $("reminder").value = String(i?.reminder || 0);
  $("duplicate").value = 0;
  $("dueDate").value = i?.dueDate || "";
  $("completed").checked = !!i?.completed;
  $("completionHistory").textContent = i?.completionComment
    ? "Commentaire de réalisation : " + i.completionComment
    : "";
  const ns = notificationSettings();
  $("taskNotify").checked = i ? !!i.notifyOnComplete : !!ns.enabled;
  $("taskNotifyEmail").value = i?.notifyEmail ?? ns.email ?? "";
  updateTaskFields();
  editingPhoto = i?.photo || "";
  renderPhoto();
  $("editor").showModal();
}
$("photo").addEventListener("change", async (e) => {
  let f = e.target.files[0];
  if (!f) return;
  if (f.size > 1024 * 1024) {
    alert("Photo trop volumineuse (maximum 1 Mo).");
    e.target.value = "";
    return;
  }
  editingPhoto = await new Promise((res, rej) => {
    let r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(f);
  });
  renderPhoto();
});
async function save(e) {
  e.preventDefault();
  if (completionPending) return;
  let id = $("itemId").value;
  let previous = items.find((x) => x.id === id);
  let item = {
    id: id || crypto.randomUUID(),
    title: $("title").value.trim(),
    destination: $("destination").value,
    category: $("category").value,
    date: $("date").value,
    start: $("start").value,
    duration: Number($("duration").value),
    priority: $("priority").value,
    notes: $("notes").value,
    location: $("itemLocation").value.trim(),
    photo: editingPhoto,
    reminder: Number($("reminder").value),
    dueDate: $("destination").value === "internal" ? $("dueDate").value : "",
    completed: $("destination").value === "internal" ? $("completed").checked : false,
    notifyOnComplete: $("destination").value === "internal" && $("taskNotify").checked,
    notifyEmail: $("destination").value === "internal" ? $("taskNotifyEmail").value.trim() : "",
    completionComment: previous?.completionComment || "",
    completedAt: previous?.completedAt || null,
    completionCycle: previous?.completionCycle || 0,
    lastNotifiedCycle: previous?.lastNotifiedCycle || 0,
    ...(previous?.allDay ? { allDay: true, endDateExclusive: previous.endDateExclusive } : {}),
  };
  if (previous?.googleOriginalColor && previous.category === item.category) {
    item.googleOriginalColor = previous.googleOriginalColor;
    item.googleOriginalColorId = previous.googleOriginalColorId;
    item.googleImported = previous.googleImported;
  }
  if (previous?.googleImported && previous.category !== item.category) {
    item.googleImported = true;
    item.googleOriginalColor = null;
    item.googleOriginalColorId = null;
  }
  if (!item.title) return;
  if (item.notifyOnComplete && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.notifyEmail)) {
    alert("Renseigne une adresse e-mail valide pour la notification.");
    return;
  }
  if (item.completed && !previous?.completed) {
    const comment = await askCompletion(item.title);
    if (comment === null) return;
    const latest = items.find((x) => x.id === id);
    if (
      id &&
      (!latest || latest.completed || (latest.completionCycle || 0) !== (previous?.completionCycle || 0))
    ) {
      alert("La tâche a changé sur un autre appareil. Rouvre-la avant de valider.");
      return;
    }
    item.completionComment = comment;
    item.completedAt = new Date().toISOString();
    item.completionCycle++;
  }
  if (id) items = items.map((x) => (x.id === id ? item : x));
  else items.push(item);
  let copies = Number($("duplicate").value) || 0;
  const duplicates = [];
  for (let n = 1; n <= copies; n++)
    duplicates.push({
      ...item,
      id: crypto.randomUUID(),
      date: localDate(addDays(parseDate(item.date), n)),
      dueDate: item.dueDate ? localDate(addDays(parseDate(item.dueDate), n)) : "",
      completed: false,
      completionComment: "",
      completedAt: null,
      completionCycle: 0,
      lastNotifiedCycle: 0,
    });
  items.push(...duplicates);
  persist(previous?.destination === "internal" && item.destination !== "internal" ? id : undefined);
  if (item.completed && !previous?.completed) void notifyTaskCompletion(item);
  if (item.destination.startsWith("google")) {
    void saveGoogleEvent(item);
    for (const duplicate of duplicates) void saveGoogleEvent(duplicate);
  }
  selected = parseDate(item.date);
  weekStart = startMonday(selected);
  $("editor").close();
  render();
}
function removeItem() {
  if (!confirm("Supprimer cet élément ?")) return;
  items = items.filter((x) => x.id !== $("itemId").value);
  persist($("itemId").value);
  $("editor").close();
  render();
}

function renderPhoto() {
  const preview = $("photoPreview");
  preview.replaceChildren();
  if (!editingPhoto) return;
  const image = document.createElement("img");
  image.className = "photo";
  image.alt = "Photo jointe";
  image.src = editingPhoto;
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "ghost";
  remove.textContent = "Retirer la photo";
  remove.onclick = () => {
    editingPhoto = "";
    $("photo").value = "";
    renderPhoto();
  };
  preview.append(image, remove);
}
