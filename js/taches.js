let activeTaskPanel = "current";
function getTempoTasks() {
  return items.filter((i) => i.destination === "internal");
}
function taskCounts() {
  const t = getTempoTasks(),
    pending = t.filter((i) => !i.completed).length,
    finished = t.length - pending;
  for (const [id, n] of [
    ["pendingTaskCount", pending],
    ["finishedTaskCount", finished],
    ["taskTabCurrentCount", pending],
    ["taskTabFinishedCount", finished],
  ]) {
    const el = $(id);
    if (el) el.textContent = n;
  }
}
function openTaskPanel(tab) {
  activeTaskPanel = tab === "finished" ? "finished" : "current";
  renderTaskPanel();
  $("taskPanel").showModal();
}
function closeTaskPanel() {
  $("taskPanel").close();
}
function switchTaskPanel(tab) {
  activeTaskPanel = tab;
  renderTaskPanel();
}
async function taskPanelToggle(id, checked) {
  const i = items.find((x) => x.id === id && x.destination === "internal");
  if (!i) return;
  await requestTaskCompletion(i, checked);
  render();
  renderTaskPanel();
}
function taskPanelEdit(id) {
  closeTaskPanel();
  openEditor(id);
}
function renderTaskPanel() {
  $("taskTabCurrent").classList.toggle("active", activeTaskPanel === "current");
  $("taskTabFinished").classList.toggle("active", activeTaskPanel === "finished");
  const now = localDate(new Date());
  const selectedTasks = getTempoTasks()
    .filter((i) => (activeTaskPanel === "finished" ? !!i.completed : !i.completed))
    .sort((a, b) => {
      if (activeTaskPanel === "current")
        return (
          (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31") ||
          a.date.localeCompare(b.date)
        );
      return b.date.localeCompare(a.date);
    });
  $("taskPanelList").innerHTML = selectedTasks.length
    ? selectedTasks
        .map((i) => {
          const due = i.dueDate ? i.dueDate.split("-").reverse().join("/") : "Non définie";
          const overdue = !i.completed && i.dueDate && i.dueDate < now;
          return (
            '<div class="task-panel-item"><input type="checkbox" aria-label="Marquer la tâche comme terminée" ' +
            (i.completed ? "checked" : "") +
            ' data-task-toggle="' +
            escapeHTML(i.id) +
            '"><div class="task-panel-info"><span class="task-panel-title ' +
            (i.completed ? "task-done" : "") +
            '">' +
            escapeHTML(i.title) +
            '</span><span class="task-panel-meta">Prévue : ' +
            escapeHTML(i.date.split("-").reverse().join("/")) +
            " · Échéance : " +
            escapeHTML(due) +
            (overdue ? ' <span class="task-panel-overdue">⚠ En retard</span>' : "") +
            "</span>" +
            (i.completed && i.completionComment
              ? '<span class="task-panel-meta" style="white-space:pre-wrap;overflow-wrap:anywhere">Commentaire : ' +
                escapeHTML(i.completionComment) +
                "</span>"
              : "") +
            '</div><button type="button" class="task-panel-edit" data-task-edit="' +
            escapeHTML(i.id) +
            '">Modifier</button></div>'
          );
        })
        .join("")
    : '<p class="task-panel-empty">Aucune tâche dans cette catégorie.</p>';
}
$("taskPanelList").addEventListener("change", (e) => {
  const c = e.target.closest("[data-task-toggle]");
  if (c) taskPanelToggle(c.dataset.taskToggle, c.checked);
});
$("taskPanelList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-task-edit]");
  if (b) taskPanelEdit(b.dataset.taskEdit);
});
