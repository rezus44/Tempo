function setView(v) {
  view = v;
  if (v === "month") weekStart = startMonday(new Date(selected.getFullYear(), selected.getMonth(), 1));
  render();
}
function goToday() {
  selected = new Date();
  weekStart = startMonday(selected);
  render();
}
function shiftWeek(n) {
  if (view === "month") {
    selected = new Date(selected.getFullYear(), selected.getMonth() + n, 1);
    weekStart = startMonday(selected);
  } else {
    weekStart = addDays(weekStart, 7 * n);
    selected = new Date(weekStart);
  }
  render();
}
function chooseDay(n) {
  selected = addDays(weekStart, n);
  view = "day";
  render();
}
function visible(i) {
  return filters[i.destination] !== false;
}
function coversDay(i, day) {
  const target = localDate(day);
  if (i.allDay)
    return i.date <= target && target < (i.endDateExclusive || localDate(addDays(parseDate(i.date), 1)));
  if (i.date === target) return true;
  const start = new Date(i.date + "T" + (i.start || "00:00") + ":00");
  const end = new Date(start.getTime() + Number(i.duration || 0) * 60000);
  const dayStart = new Date(target + "T00:00:00");
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  return start < dayEnd && end > dayStart;
}
function displayTime(i, day) {
  return i.allDay ? "Journée entière" : i.date === localDate(day) ? i.start : "↳ Suite";
}
function openSettings(section) {
  const area = $("settingsArea");
  if (section === "siri") window.dispatchEvent(new Event("tempo-voice-settings"));
  area.hidden = false;
  document
    .querySelectorAll(".settings-section")
    .forEach((el) => (el.hidden = el.dataset.settings !== section));
  const names = {
    siri: "Dictée Siri",
    calendars: "Calendriers visibles",
    colors: "Typologies et couleurs",
    connection: "Connexion des calendriers",
    backup: "Sauvegarde et transfert",
    cloud: "Synchronisation Tempo",
    notifications: "Notifications",
  };
  $("settingsHeading").textContent = names[section] || "Paramètres";
  $("settingsMenu").open = false;
  area.scrollIntoView({ behavior: "smooth", block: "start" });
}
function closeSettings() {
  $("settingsArea").hidden = true;
}
function render() {
  taskCounts();
  renderCategories();
  $("dayBtn").classList.toggle("active", view === "day");
  $("weekBtn").classList.toggle("active", view === "week");
  $("monthBtn").classList.toggle("active", view === "month");
  $("range").textContent =
    view === "month"
      ? selected.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
      : fmt(weekStart) + " – " + fmt(addDays(weekStart, 6));
  $("days").innerHTML = Array.from({ length: 7 }, (_, n) => {
    let d = addDays(weekStart, n);
    return `<button class="${localDate(d) === localDate(selected) ? "active" : ""}" data-day-drop="${localDate(d)}" onclick="chooseDay(${n})"><small>${["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"][n]}</small>${d.getDate()}</button>`;
  }).join("");
  $("filters").innerHTML = Object.keys(names)
    .map(
      (k) =>
        `<button class="filter ${filters[k] === false ? "off" : ""}" onclick="toggleFilter('${k}')"><span class="dot" style="--c:${colors[k]}"></span>${names[k]}</button>`,
    )
    .join("");
  let sorted = items.filter(visible).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  if (view === "month") {
    renderMonth(sorted);
    return;
  }
  if (view === "day") {
    let a = sorted.filter((i) => coversDay(i, selected));
    $("heading").textContent = selected.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    $("count").textContent = a.length + " élément(s)";
    $("entries").innerHTML =
      (a.some((i) => i.allDay)
        ? '<div class="all-day-title">Journée entière</div>' +
          a
            .filter((i) => i.allDay)
            .map(eventCard)
            .join("")
        : "") +
        a
          .filter((i) => !i.allDay)
          .map(eventCard)
          .join("") || '<p class="muted">Aucun élément prévu. Ajoute une tâche ou un rendez-vous.</p>';
    if (a.some((i) => !i.allDay))
      $("entries").insertAdjacentHTML(
        "afterbegin",
        '<p class="day-time-hint">Glisser verticalement pour changer l’heure (15 min) ou vers une date du bandeau pour changer de jour.</p>',
      );
    attachDayDrag();
  } else {
    renderWeekGrid(sorted);
  }
}
function renderWeekGrid(sorted) {
  let days = Array.from({ length: 7 }, (_, n) => addDays(weekStart, n));
  renderCalendarBoard(
    days,
    sorted,
    "Semaine du " + fmt(weekStart) + " au " + fmt(addDays(weekStart, 6)),
    true,
  );
}
function renderMonth(sorted) {
  const first = new Date(selected.getFullYear(), selected.getMonth(), 1, 12),
    start = startMonday(first);
  let days = Array.from({ length: 42 }, (_, n) => addDays(start, n));
  renderCalendarBoard(
    days,
    sorted,
    first.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
    false,
  );
}
function eventEndExclusive(i) {
  if (i.allDay) return i.endDateExclusive || localDate(addDays(parseDate(i.date), 1));
  let start = new Date(i.date + "T" + (i.start || "00:00") + ":00");
  let end = new Date(start.getTime() + Number(i.duration || 0) * 60000);
  let last = new Date(end.getTime() - 1);
  return localDate(addDays(parseDate(localDate(last)), 1));
}
function renderCalendarBoard(days, sorted, heading, isWeek) {
  const today = localDate(new Date());
  let relevant = sorted.filter((i) => days.some((d) => coversDay(i, d)));
  $("heading").textContent = heading;
  $("count").textContent = relevant.length + " élément(s)";
  let html =
    '<div class="calendar-board">' +
    ["L", "M", "M", "J", "V", "S", "D"]
      .map((d) => '<div class="calendar-head">' + d + "</div>")
      .join("");
  for (let w = 0; w < days.length; w += 7) {
    let week = days.slice(w, w + 7),
      start = localDate(week[0]),
      end = localDate(addDays(week[6], 1));
    let segments = relevant
      .filter((i) => i.date < end && eventEndExclusive(i) > start)
      .map((i) => {
        let from = Math.max(0, Math.round((parseDate(i.date) - parseDate(start)) / 86400000)),
          to = Math.min(7, Math.round((parseDate(eventEndExclusive(i)) - parseDate(start)) / 86400000));
        return { i, from, to };
      })
      .filter((x) => x.to > x.from)
      .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from));
    let rows = [];
    for (let x of segments) {
      let row = 0;
      while (rows[row] && rows[row].some((y) => x.from < y.to && x.to > y.from)) row++;
      (rows[row] || (rows[row] = [])).push(x);
      x.row = row;
    }
    let maxRows = isWeek ? 8 : 4;
    html += '<div class="calendar-week">';
    for (let d of week) {
      let date = localDate(d);
      html +=
        '<div class="calendar-date ' +
        (!isWeek && d.getMonth() !== selected.getMonth() ? "out" : "") +
        '" data-drop-date="' +
        date +
        '"><button class="' +
        (date === today ? "today" : "") +
        '" onclick="jumpToDate(this.parentElement.dataset.dropDate)">' +
        d.getDate() +
        "</button></div>";
    }
    for (let x of segments) {
      if (x.row >= maxRows) continue;
      let i = x.i;
      let cls =
        (x.from === 0 ? "segment-middle" : "segment-start") +
        " " +
        (x.to === 7 ? "segment-middle" : "segment-end") +
        (i.completed ? " task-done" : "");
      let title =
        (i.destination === "internal" ? (i.completed ? "☑ " : "☐ ") : "") + escapeHTML(i.title);
      html +=
        '<button type="button" class="calendar-span ' +
        cls +
        '" data-drag-id="' +
        escapeHTML(i.id) +
        '" style="--c:' +
        displayColor(i) +
        ";grid-column:" +
        (x.from + 1) +
        " / " +
        (x.to + 1) +
        ";grid-row:" +
        (x.row + 2) +
        '" title="' +
        escapeHTML(i.title) +
        '" onclick="calendarOpen(event,this)">' +
        title +
        "</button>";
    }
    if (segments.some((x) => x.row >= maxRows))
      html +=
        '<span class="calendar-more" style="grid-column:1 / -1;grid-row:' +
        (maxRows + 2) +
        '">Autres événements : ouvrir une journée pour les consulter</span>';
    html += "</div>";
  }
  html += "</div>";
  $("entries").innerHTML = html;
  attachCalendarDrag();
}
let suppressCalendarClickUntil = 0;
function calendarOpen(e, el) {
  if (Date.now() < suppressCalendarClickUntil) {
    e.preventDefault();
    return;
  }
  openEditor(el.dataset.dragId);
}
function snapQuarter(minutes) {
  return Math.max(0, Math.min(1425, Math.round(minutes / 15) * 15));
}
function minutesToTime(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}
function timeToMinutes(time) {
  let [h, m] = String(time || "09:00")
    .split(":")
    .map(Number);
  return h * 60 + m;
}
function commitMove(id, date, time) {
  let i = items.find((x) => x.id === id);
  if (!i) return;
  if (i.date === date && (i.allDay || i.start === time)) return;
  let delta = Math.round((parseDate(date) - parseDate(i.date)) / 86400000);
  i.date = date;
  if (!i.allDay && time) i.start = time;
  if (i.allDay && i.endDateExclusive)
    i.endDateExclusive = localDate(addDays(parseDate(i.endDateExclusive), delta));
  persist();
  selected = parseDate(date);
  weekStart = startMonday(selected);
  render();
  if (i.destination.startsWith("google")) void saveGoogleEvent(i);
}
function moveCalendarItem(id, date) {
  let i = items.find((x) => x.id === id);
  if (!i) return;
  if (view === "week" && !i.allDay) {
    openMoveTimeDialog(id, date);
    return;
  }
  if (i.date === date) return;
  if (confirm("Déplacer « " + i.title + " » au " + date.split("-").reverse().join("/") + " ?"))
    commitMove(id, date, i.start);
}
let pendingMoveId = null;
function openMoveTimeDialog(id, date, proposedTime) {
  const i = items.find((x) => x.id === id);
  if (!i) return;
  pendingMoveId = id;
  const select = $("moveTimeStart");
  if (!select.options.length)
    select.innerHTML = Array.from({ length: 96 }, (_, n) => {
      let t = minutesToTime(n * 15);
      return '<option value="' + t + '">' + t + "</option>";
    }).join("");
  $("moveTimeDate").value = date;
  $("moveTimeTitle").textContent = i.title + " · Durée : " + i.duration + " min";
  select.value = proposedTime || minutesToTime(snapQuarter(timeToMinutes(i.start)));
  updateMoveEnd();
  $("moveTimeDialog").showModal();
}
function updateMoveEnd() {
  let i = items.find((x) => x.id === pendingMoveId);
  if (!i) return;
  let total = timeToMinutes($("moveTimeStart").value) + Number(i.duration || 0);
  $("moveTimeEnd").textContent =
    "Fin prévue : " +
    minutesToTime(total % 1440) +
    (total >= 1440 ? " (lendemain)" : "") +
    " · Durée conservée";
}
$("moveTimeStart").addEventListener("change", updateMoveEnd);
$("moveTimeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!pendingMoveId) return;
  let id = pendingMoveId,
    date = $("moveTimeDate").value,
    time = $("moveTimeStart").value;
  pendingMoveId = null;
  $("moveTimeDialog").close();
  commitMove(id, date, time);
});

let suppressDayClickUntil = 0;
function dayCardOpen(e, id) {
  if (Date.now() < suppressDayClickUntil) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  openEditor(id);
}
function attachDayDrag() {
  const entries = $("entries");
  let drag = null;
  const clear = () =>
    document
      .querySelectorAll(".day-drop-target")
      .forEach((el) => el.classList.remove("day-drop-target"));
  const targetAt = (x, y) => {
    const node = document.elementFromPoint(x, y);
    return node?.closest("[data-day-drop]") || null;
  };
  const position = (x, y) => {
    if (!drag) return;
    drag.x = x;
    drag.y = y;
    clear();
    drag.target = targetAt(x, y);
    if (drag.target) drag.target.classList.add("day-drop-target");
    const i = items.find((item) => item.id === drag.id);
    if (i && !i.allDay) {
      const delta = Math.round((y - drag.sy) / 24) * 15;
      drag.newTime = minutesToTime(snapQuarter(timeToMinutes(i.start) + delta));
    }
    if (drag.ghost) {
      drag.ghost.textContent =
        "Déplacer : " +
        drag.el.querySelector("strong")?.textContent.trim().slice(0, 35) +
        (i && !i.allDay ? " · " + drag.newTime : "");
      drag.ghost.style.left = Math.max(5, Math.min(x + 12, window.innerWidth - 215)) + "px";
      drag.ghost.style.top = Math.max(5, y - 52) + "px";
    }
  };
  const activate = () => {
    if (!drag || drag.active) return;
    drag.active = true;
    clearTimeout(drag.timer);
    drag.ghost = document.createElement("div");
    drag.ghost.className = "drag-ghost";
    drag.ghost.textContent = "Déplacer : " + drag.el.textContent.trim().slice(0, 65);
    document.body.appendChild(drag.ghost);
    document.body.classList.add("day-dragging");
    position(drag.x, drag.y);
  };
  const finish = (cancel) => {
    if (!drag) return;
    let d = drag;
    clearTimeout(d.timer);
    d.ghost?.remove();
    document.body.classList.remove("day-dragging");
    clear();
    drag = null;
    if (d.active) {
      suppressDayClickUntil = Date.now() + 1100;
      if (cancel) return;
      const i = items.find((item) => item.id === d.id);
      if (!i) return;
      if (d.target) {
        const date = d.target.dataset.dayDrop;
        if (i.allDay) {
          moveCalendarItem(d.id, date);
        } else {
          openMoveTimeDialog(d.id, date, d.newTime);
        }
        return;
      }
      if (!i.allDay && d.newTime && d.newTime !== i.start) {
        openMoveTimeDialog(d.id, i.date, d.newTime);
      }
    }
  };
  // Capture globale pour ne pas perdre le mouvement lorsque le pointeur sort de la fiche.
  entries.addEventListener(
    "pointerdown",
    (e) => {
      let el = e.target.closest("[data-day-drag]");
      if (!el || e.button !== 0 || e.target.closest("input,button,a")) return;
      drag = {
        el,
        id: el.dataset.dayDrag,
        pid: e.pointerId,
        type: e.pointerType,
        sx: e.clientX,
        sy: e.clientY,
        x: e.clientX,
        y: e.clientY,
        active: false,
        ghost: null,
        target: null,
        timer: null,
      };
      if (e.pointerType !== "mouse") drag.timer = setTimeout(activate, 500);
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
    },
    true,
  );
  entries.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      let distance = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
      if (!drag.active && drag.type === "mouse" && distance > 4) activate();
      if (!drag.active && drag.type !== "mouse" && distance > 12) {
        finish(true);
        return;
      }
      if (drag.active) {
        if (e.cancelable) e.preventDefault();
        position(e.clientX, e.clientY);
      }
    },
    { capture: true, passive: false },
  );
  entries.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      if (drag.active) {
        e.preventDefault();
        e.stopPropagation();
        position(e.clientX, e.clientY);
      }
      finish(false);
    },
    true,
  );
  entries.addEventListener("pointercancel", () => finish(true), true);
  entries.addEventListener(
    "dragstart",
    (e) => {
      if (e.target.closest("[data-day-drag]")) e.preventDefault();
    },
    true,
  );
  entries.addEventListener(
    "contextmenu",
    (e) => {
      if (drag) {
        e.preventDefault();
        if (!drag.active) activate();
      }
    },
    true,
  );
}
function attachCalendarDrag() {
  const board = $("entries").querySelector(".calendar-board");
  if (!board) return;
  // Délégation : le suivi reste actif même lorsque le pointeur quitte la carte.
  let drag = null;
  const dropAt = (x, y) => {
    const node = document.elementFromPoint(x, y);
    const week = node?.closest(".calendar-week");
    if (!week || !board.contains(week)) return null;
    const r = week.getBoundingClientRect();
    const col = Math.max(0, Math.min(6, Math.floor(((x - r.left) / r.width) * 7)));
    return week.querySelectorAll("[data-drop-date]")[col] || null;
  };
  const clearMarks = () =>
    board.querySelectorAll(".drop-target").forEach((n) => n.classList.remove("drop-target"));
  const show = () => {
    if (!drag || drag.active) return;
    drag.active = true;
    clearTimeout(drag.timer);
    drag.ghost = document.createElement("div");
    drag.ghost.className = "drag-ghost";
    drag.ghost.textContent = "Déplacer : " + drag.el.textContent.trim();
    document.body.appendChild(drag.ghost);
    board.classList.add("dragging");
    position(drag.x, drag.y);
  };
  const position = (x, y) => {
    if (!drag) return;
    drag.x = x;
    drag.y = y;
    clearMarks();
    drag.target = dropAt(x, y);
    if (drag.target) drag.target.classList.add("drop-target");
    if (drag.ghost) {
      drag.ghost.style.left = Math.min(x + 12, window.innerWidth - 170) + "px";
      drag.ghost.style.top = Math.max(5, y - 52) + "px";
    }
  };
  const finish = (cancel) => {
    if (!drag) return;
    const d = drag;
    clearTimeout(d.timer);
    if (d.ghost) d.ghost.remove();
    board.classList.remove("dragging");
    clearMarks();
    drag = null;
    if (d.active) {
      suppressCalendarClickUntil = Date.now() + 1100;
      if (!cancel && d.target) moveCalendarItem(d.id, d.target.dataset.dropDate);
    }
  };
  board.addEventListener(
    "pointerdown",
    (e) => {
      const el = e.target.closest("[data-drag-id]");
      if (!el || e.button !== 0) return;
      if (drag) finish(true);
      drag = {
        el,
        id: el.dataset.dragId,
        pid: e.pointerId,
        type: e.pointerType,
        sx: e.clientX,
        sy: e.clientY,
        x: e.clientX,
        y: e.clientY,
        active: false,
        ghost: null,
        target: null,
        timer: null,
      };
      if (e.pointerType === "mouse") {
        /* Le PC démarre au premier mouvement. */
      } else {
        drag.timer = setTimeout(show, 500);
      }
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
    },
    true,
  );
  board.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const dist = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
      if (!drag.active && drag.type === "mouse" && dist > 4) show();
      if (!drag.active && drag.type !== "mouse" && dist > 12) {
        finish(true);
        return;
      }
      if (drag.active) {
        if (e.cancelable) e.preventDefault();
        position(e.clientX, e.clientY);
      }
    },
    { capture: true, passive: false },
  );
  board.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const active = drag.active;
      if (active) {
        e.preventDefault();
        e.stopPropagation();
        position(e.clientX, e.clientY);
      }
      finish(false);
    },
    true,
  );
  board.addEventListener("pointercancel", () => finish(true), true);
  board.addEventListener(
    "lostpointercapture",
    () => {
      if (drag && !drag.active) finish(true);
    },
    true,
  );
  board.addEventListener(
    "click",
    (e) => {
      if (Date.now() < suppressCalendarClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  board.addEventListener(
    "dragstart",
    (e) => {
      if (e.target.closest("[data-drag-id]")) e.preventDefault();
    },
    true,
  );
  board.addEventListener(
    "contextmenu",
    (e) => {
      if (drag) {
        e.preventDefault();
        if (!drag.active) show();
      }
    },
    true,
  );
}
function jumpToDate(date) {
  selected = parseDate(date);
  weekStart = startMonday(selected);
  view = "day";
  render();
}
async function toggleTask(id) {
  let i = items.find((x) => x.id === id);
  if (!i || i.destination !== "internal") return;
  await requestTaskCompletion(i, !i.completed);
  render();
}
function taskInfo(i) {
  if (i.destination !== "internal") return "";
  let due = i.dueDate
    ? '<span class="task-meta"> · Échéance : ' +
      escapeHTML(i.dueDate.split("-").reverse().join("/")) +
      (i.dueDate < localDate(new Date()) && !i.completed ? " ⚠ En retard" : "") +
      "</span>"
    : "";
  return due;
}
function eventCard(i) {
  return `<div class="timeline"><span class="time">${escapeHTML(displayTime(i, selected))}</span><div class="event day-drag-card" data-day-drag="${escapeHTML(i.id)}" style="--c:${displayColor(i)}" onclick="dayCardOpen(event,'${i.id}')"><strong class="${i.completed ? "task-done" : ""}">${i.destination === "internal" ? `<input type="checkbox" aria-label="Tâche terminée" ${i.completed ? "checked" : ""} onclick="event.stopPropagation()" onchange="toggleTask('${i.id}')"> ` : ""}${escapeHTML(i.title)} ${i.priority === "Haute" ? "❗" : ""}</strong><small>${i.allDay ? "Journée entière · " : i.duration + " min · "}${names[i.destination]} · <span class="category-tag" style="--cat:${displayColor(i)}">${escapeHTML(getCategory(i).name)}</span> ${i.photo ? " · 📷" : ""}${taskInfo(i)}</small>${i.notes ? `<div class="notice" style="margin-top:6px">${escapeHTML(i.notes).slice(0, 90)}</div>` : ""}</div></div>`;
}
function toggleFilter(k) {
  filters[k] = filters[k] === false ? true : false;
  localStorage.setItem(FKEY, JSON.stringify(filters));
  render();
}
