function updateTaskFields() {
  $("taskFields").hidden = $("destination").value !== "internal";
}
$("destination").addEventListener("change", updateTaskFields);
const NOTIFY_SETTINGS_KEY = "tempo-notify-settings-v1";
function notificationSettings() {
  try {
    return JSON.parse(localStorage.getItem(NOTIFY_SETTINGS_KEY) || "{}");
  } catch {
    return {};
  }
}
function saveNotificationSettings() {
  const settings = {
    ...notificationSettings(),
    email: $("defaultNotifyEmail").value.trim(),
    enabled: $("defaultNotifyEnabled").checked,
  };
  localStorage.setItem(NOTIFY_SETTINGS_KEY, JSON.stringify(settings));
  window.tempoCloudSettingsChanged?.();
}
function initNotificationSettings() {
  const n = notificationSettings();
  $("defaultNotifyEmail").value = n.email || "";
  $("defaultNotifyEnabled").checked = !!n.enabled;
}
const notificationPending = new Set();
async function notifyTaskCompletion(item) {
  if (!item || item.destination !== "internal" || !item.notifyOnComplete || !item.notifyEmail) return;
  const cycle = item.completionCycle || 0,
    key = item.id + ":" + cycle;
  if (item.lastNotifiedCycle === cycle || notificationPending.has(key)) return;
  notificationPending.add(key);
  try {
    if (window.tempoCloudClaim && !(await window.tempoCloudClaim(item, cycle))) return;
    const r = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: "service_i5qi8fo",
        template_id: "template_uxgr24r",
        user_id: "IJH4KhoFFoTzcUAdD",
        template_params: {
          to_email: item.notifyEmail,
          task_name: item.title,
          completion_date: new Date(item.completedAt || Date.now()).toLocaleString("fr-FR"),
          completion_comment: item.completionComment || "",
        },
      }),
    });
    if (!r.ok) throw Error("HTTP " + r.status);
    const current = items.find((x) => x.id === item.id);
    if (current && current.completionCycle === cycle) {
      current.lastNotifiedCycle = cycle;
      persist();
    }
    await window.tempoCloudSent?.(item, cycle);
    alert("Notification envoyée à " + item.notifyEmail);
  } catch (e) {
    alert(
      "Tâche terminée, mais envoi non confirmé : " +
        e.message +
        ". Vérifiez l’historique EmailJS avant de réessayer.",
    );
  } finally {
    notificationPending.delete(key);
  }
}
let completionPending = false;
function askCompletion(title) {
  if (completionPending) return Promise.resolve(null);
  completionPending = true;
  const d = $("completionDialog"),
    f = $("completionForm");
  $("completionTitle").textContent = title;
  $("completionInput").value = "";
  return new Promise((resolve) => {
    let result = null;
    f.onsubmit = (e) => {
      e.preventDefault();
      result = $("completionInput").value.trim();
      d.close();
    };
    d.addEventListener(
      "close",
      () => {
        completionPending = false;
        f.onsubmit = null;
        resolve(result);
      },
      { once: true },
    );
    d.showModal();
  });
}
async function requestTaskCompletion(item, completed) {
  if (completed && !item.completed) {
    const cycle = item.completionCycle || 0;
    const comment = await askCompletion(item.title);
    if (comment === null) return;
    const current = items.find((x) => x.id === item.id);
    if (!current || current.completed || (current.completionCycle || 0) !== cycle) return;
    current.completionComment = comment;
    current.completedAt = new Date().toISOString();
    markTaskCompletion(current, true);
  } else markTaskCompletion(item, completed);
}
function markTaskCompletion(item, completed) {
  const was = !!item.completed;
  item.completed = completed;
  if (!was && completed) {
    item.completionCycle = (item.completionCycle || 0) + 1;
  }
  persist();
  if (!was && completed) void notifyTaskCompletion(item);
}
