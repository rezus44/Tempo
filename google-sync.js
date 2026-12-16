/* Tempo: Google event color preservation. Tokens only in memory. */
let googleToken = null;
let googleTokenClient = null;
let googleCalendars = [];
let googleColors = null;
const GOOGLE_SCOPE =
  "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly";
const G_MAP_KEY = "tempo-google-links-v3";
const G_CAL_KEY = "tempo-google-calendar-v3";
const G_CLIENT_KEY = "tempo-google-client-v3";
function validLink(link) {
  return (
    typeof link?.calendarId === "string" &&
    link.calendarId &&
    typeof link.eventId === "string" &&
    link.eventId
  );
}
let googleLinks = null;
try {
  const saved = JSON.parse(localStorage.getItem(G_MAP_KEY) ?? "{}");
  if (storageReady && isRecord(saved) && Object.values(saved).every(validLink)) googleLinks = saved;
} catch {}
if (!googleLinks) gStatus("Liens Google illisibles. Synchronisation suspendue.");
function gStatus(s) {
  document.getElementById("googleStatus").textContent = s;
}
function saveGoogleLinks() {
  localStorage.setItem(G_MAP_KEY, JSON.stringify(googleLinks));
}
function googleReady() {
  return !!(window.google && google.accounts && google.accounts.oauth2);
}
let googleExpires = 0,
  refreshInFlight = null,
  googleGeneration = 0;
async function acceptGoogleToken(result, generation) {
  if (generation !== googleGeneration) throw Error("Connexion annulée");
  if (!result.access_token) throw Error("Jeton Google absent");
  googleToken = result.access_token;
  googleExpires = Date.now() + Number(result.expires_in || 3600) * 1000;
}
async function refreshGoogle() {
  if (!refreshInFlight) {
    const generation = googleGeneration;
    refreshInFlight = (async () => {
      await acceptGoogleToken(await window.tempoGoogleCall({ action: "refresh" }), generation);
    })().finally(() => (refreshInFlight = null));
  }
  return refreshInFlight;
}
function connectGoogle() {
  if (!window.tempoGoogleCall || !window.tempoGoogleLoggedIn?.()) {
    openSettings("cloud");
    return;
  }
  if (!googleReady()) return gStatus("Bibliothèque Google indisponible.");
  const clientId = "210183003682-n1mkgqu3i5enpt47rkpmi780o16i1162.apps.googleusercontent.com";
  const generation = ++googleGeneration;
  try {
    googleTokenClient = google.accounts.oauth2.initCodeClient({
      client_id: clientId,
      scope: GOOGLE_SCOPE,
      ux_mode: "popup",
      callback: async (response) => {
        try {
          if (response.error || !response.code) throw Error(response.error || "Code absent");
          await acceptGoogleToken(
            await window.tempoGoogleCall({ action: "exchange", code: response.code }),
            generation,
          );
          await loadGoogleCalendars();
          gStatus("Google connecté. Choisis l’agenda dans les paramètres.");
          await autoGoogleRead();
        } catch (e) {
          gStatus(e.message);
        }
      },
    });
    googleTokenClient.requestCode();
  } catch (e) {
    gStatus(e.message);
  }
}
let autoBusy = false,
  lastAuto = 0;
async function autoGoogleRead() {
  if (
    autoBusy ||
    !window.tempoGoogleLoggedIn?.() ||
    document.hidden ||
    !navigator.onLine ||
    Date.now() - lastAuto < 3000
  )
    return;
  autoBusy = true;
  lastAuto = Date.now();
  try {
    if (!googleToken || Date.now() > googleExpires - 60000) await refreshGoogle();
    await loadGoogleCalendars();
    if (!googleCalendars.length) return;
    const selected = $("googleCalendar").value;
    if (selected) await syncGoogle();
    const voiceCalendar = await window.voiceDefaultCalendar?.();
    if (
      voiceCalendar &&
      voiceCalendar !== selected &&
      googleCalendars.some((c) => c.id === voiceCalendar)
    )
      await queueGoogleOperation(() => readGoogleEvents(voiceCalendar));
  } catch (e) {
    gStatus("Google : " + e.message);
  } finally {
    autoBusy = false;
  }
}
window.tempoGoogleResume = autoGoogleRead;
window.addEventListener("focus", autoGoogleRead);
window.addEventListener("pageshow", autoGoogleRead);
window.addEventListener("online", autoGoogleRead);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) autoGoogleRead();
});
window.tempoGoogleClear = () => {
  googleGeneration++;
  googleToken = null;
  googleExpires = 0;
  googleCalendars = [];
  window.dispatchEvent(new Event("tempo-agendas"));
  document.getElementById("googleCalendar").replaceChildren();
  gStatus("Compte Tempo déconnecté");
};
async function gFetch(path, opts = {}) {
  if (!googleToken || Date.now() > googleExpires - 60000) await refreshGoogle();
  const r = await fetch("https://www.googleapis.com/calendar/v3" + path, {
    ...opts,
    headers: {
      Authorization: "Bearer " + googleToken,
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  if (r.status === 401) {
    googleToken = null;
    throw Error("Session Google expirée. Reconnecte-toi.");
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const error = Error(body.error?.message || "Erreur Google " + r.status);
    error.status = r.status;
    throw error;
  }
  return body;
}
async function loadGoogleCalendars() {
  if (!window.tempoGoogleLoggedIn?.())
    return gStatus("Connecte d’abord ton compte Tempo avec le bouton ci-dessus.");
  gStatus("Chargement des agendas Google…");
  try {
    const result = await gFetch("/users/me/calendarList?maxResults=250");
    googleCalendars = (result.items || []).filter((c) => ["owner", "writer"].includes(c.accessRole));
    window.dispatchEvent(new Event("tempo-agendas"));
    const select = document.getElementById("googleCalendar");
    const saved = select.value || localStorage.getItem(G_CAL_KEY);
    select.replaceChildren(new Option("Choisir un agenda Google", ""));
    for (const c of googleCalendars) {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.summary + (c.primary ? " (principal)" : "");
      select.appendChild(opt);
    }
    select.value = googleCalendars.some((c) => c.id === saved) ? saved : "";
    try {
      googleColors = await gFetch("/colors");
    } catch (e) {
      googleColors = null;
    }
    gStatus(
      googleCalendars.length +
        " calendrier(s) modifiable(s) trouvé(s). Sélectionne un calendrier, puis lance la synchronisation.",
    );
  } catch (e) {
    gStatus("Impossible de charger les calendriers : " + e.message);
  }
}
function googleEventFromItem(i) {
  const cat = getCategory(i);
  const locationFields = i.location ? { location: i.location } : {};
  if (i.allDay && i.endDateExclusive) {
    return {
      summary: i.title,
      ...locationFields,
      description: (i.notes || "") + "\n\n[Tempo ID: " + i.id + "]",
      start: { date: i.date },
      end: { date: i.endDateExclusive },
      colorId: i.googleOriginalColorId || cat.googleColorId || closestGoogle(cat.color),
    };
  }
  const start = new Date(i.date + "T" + i.start + ":00");
  const end = new Date(start.getTime() + Number(i.duration) * 60000);
  return {
    summary: i.title,
    ...locationFields,
    description: (i.notes || "") + "\n\n[Tempo ID: " + i.id + "]",
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    colorId: i.googleOriginalColorId || cat.googleColorId || closestGoogle(cat.color),
  };
}
function googleColorOf(e, calendarId) {
  const calendar = googleCalendars.find((c) => c.id === calendarId);
  const explicit = e.colorId
    ? googleColors?.event?.[String(e.colorId)]?.background ||
      googlePalette.find((p) => p[0] === String(e.colorId))?.[1]
    : null;
  return explicit || calendar?.backgroundColor || "#7986cb";
}
function localFromGoogle(e, calendarId) {
  if (e.status === "cancelled") return null;
  const allDay = Boolean(e.start?.date);
  const rawStart = allDay ? e.start.date : e.start?.dateTime;
  if (!rawStart) return null;
  const d = allDay ? new Date(rawStart + "T12:00:00") : new Date(rawStart);
  const end = allDay
    ? new Date((e.end?.date || rawStart) + "T12:00:00")
    : new Date(e.end?.dateTime || rawStart);
  return {
    id: crypto.randomUUID(),
    title: e.summary || "Sans titre",
    destination: "google-personal",
    category: "pers",
    googleImported: true,
    googleOriginalColor: googleColorOf(e, calendarId),
    googleOriginalColorId: e.colorId || null,
    date: localDate(d),
    start: allDay
      ? "00:00"
      : String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"),
    duration: Math.max(5, Math.round((end - d) / 60000)),
    allDay,
    endDateExclusive: allDay ? e.end?.date || rawStart : null,
    priority: "Normale",
    location: e.location || "",
    notes: (e.description || "").replace(/\n\n\[Tempo ID: [^\]]+\]/g, ""),
    photo: "",
    reminder: 0,
  };
}

let googleOperations = Promise.resolve();
function queueGoogleOperation(operation) {
  if (!googleLinks) {
    gStatus("Synchronisation Google suspendue.");
    return Promise.resolve();
  }
  const pending = googleOperations.then(operation);
  googleOperations = pending.catch(() => {});
  return pending;
}
function syncGoogle() {
  const calendarId = document.getElementById("googleCalendar").value;
  return queueGoogleOperation(() => readGoogleEvents(calendarId));
}
document.getElementById("googleCalendar").addEventListener("change", () => {
  localStorage.setItem(G_CAL_KEY, document.getElementById("googleCalendar").value);
  void syncGoogle();
});

async function saveGoogleEvent(item, requestedCalendar) {
  if (requestedCalendar && !googleLinks) throw Error("Liens Google indisponibles.");
  if (!item.destination.startsWith("google")) return;
  const selected = document.getElementById("googleCalendar").value;
  const payload = googleEventFromItem(item);
  const hash = JSON.stringify(payload);
  const generation = googleGeneration;
  try {
    await queueGoogleOperation(async () => {
      if (generation !== googleGeneration || !window.tempoGoogleLoggedIn?.())
        throw Error("Connecte Google dans les paramètres.");
      const link = googleLinks[item.id];
      const calendarId = requestedCalendar || link?.calendarId || selected;
      if (requestedCalendar) {
        if (
          !googleCalendars.some((c) => c.id === calendarId && ["owner", "writer"].includes(c.accessRole))
        )
          throw Error("Agenda indisponible.");
        if (link) throw Error("Rendez-vous déjà enregistré.");
        const access = await gFetch("/users/me/calendarList/" + encodeURIComponent(calendarId));
        if (
          access.id !== calendarId ||
          !["owner", "writer"].includes(access.accessRole) ||
          generation !== googleGeneration
        )
          throw Error("Écriture refusée sur cet agenda.");
      }
      if (!googleCalendars.some((calendar) => calendar.id === calendarId))
        throw Error("Choisis un agenda Google modifiable dans les paramètres.");
      if (hash === link?.localHash) return;
      const eventsPath = "/calendars/" + encodeURIComponent(calendarId) + "/events";
      let result;
      if (link) {
        if (!link.etag) throw Error("Actualise l’agenda Google avant de modifier ce rendez-vous.");
        const baseline = JSON.parse(link.localHash || "{}");
        const changes = Object.fromEntries(
          Object.entries(payload).filter(
            ([key, value]) => JSON.stringify(value) !== JSON.stringify(baseline[key]),
          ),
        );
        if (baseline.location && !payload.location) changes.location = "";
        result = await gFetch(eventsPath + "/" + encodeURIComponent(link.eventId), {
          method: "PATCH",
          headers: { "If-Match": link.etag },
          body: JSON.stringify(changes),
        });
      } else {
        // A stable Google ID makes a retry safe if the first response was lost.
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(item.id));
        const eventId = Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
        try {
          result = await gFetch(eventsPath, {
            method: "POST",
            body: JSON.stringify({ ...payload, id: eventId }),
          });
        } catch (error) {
          if (error.status !== 409) throw error;
          const existing = await gFetch(eventsPath + "/" + eventId);
          if (
            existing.status === "cancelled" ||
            existing.description !== payload.description ||
            JSON.stringify(
              googleEventFromItem({ ...localFromGoogle(existing, calendarId), id: item.id }),
            ) !== hash
          ) {
            throw Error("Un rendez-vous existe déjà dans Google. Vérifie-le avant de réessayer.");
          }
          result = existing;
        }
      }
      if (!result?.id) throw Error("Confirmation Google absente.");
      googleLinks[item.id] = { calendarId, eventId: result.id, etag: result.etag, localHash: hash };
      saveGoogleLinks();
      gStatus("Rendez-vous enregistré dans Google Agenda.");
    });
  } catch (error) {
    if (requestedCalendar) throw error;
    const detail =
      error.status === 412
        ? "Le rendez-vous a changé dans Google depuis sa dernière lecture. Vérifie les deux versions."
        : error.message;
    alert("Rendez-vous conservé dans Tempo. Google Agenda : " + detail);
  }
}
async function readGoogleEvents(cal) {
  if (!window.tempoGoogleLoggedIn?.())
    return gStatus("Connecte d’abord ton compte Tempo avec le bouton ci-dessus.");
  if (!googleToken || Date.now() > googleExpires - 60000) {
    try {
      await refreshGoogle();
    } catch (e) {
      return gStatus("Google : " + e.message);
    }
  }
  if (!googleToken) {
    gStatus("Connecte Google avant de synchroniser.");
    return;
  }
  if (!googleCalendars.some((calendar) => calendar.id === cal)) {
    gStatus("Choisis un agenda Google dans les paramètres.");
    return;
  }
  gStatus("Synchronisation en cours…");
  let imported = 0;
  try {
    // Import a limited rolling window; do not delete local events based on missing remote results.
    const lower = new Date();
    lower.setMonth(lower.getMonth() - 3);
    const upper = new Date();
    upper.setMonth(upper.getMonth() + 12);
    let page = "",
      remote = [];
    do {
      const q = new URLSearchParams({
        timeMin: lower.toISOString(),
        timeMax: upper.toISOString(),
        singleEvents: "true",
        maxResults: "250",
        ...(page ? { pageToken: page } : {}),
      });
      const r = await gFetch("/calendars/" + encodeURIComponent(cal) + "/events?" + q);
      remote.push(...(r.items || []));
      page = r.nextPageToken || "";
    } while (page && remote.length < 3000);
    const byId = new Map(remote.map((e) => [e.id, e]));
    const tracked = new Set(
      Object.values(googleLinks)
        .filter((x) => x.calendarId === cal)
        .map((x) => x.eventId),
    );
    for (const e of remote) {
      if (tracked.has(e.id) || e.status === "cancelled") continue;
      const newItem = localFromGoogle(e, cal);
      if (!newItem) continue;
      tracked.add(e.id);
      items.push(newItem);
      googleLinks[newItem.id] = {
        calendarId: cal,
        eventId: e.id,
        etag: e.etag,
        localHash: JSON.stringify(googleEventFromItem(newItem)),
      };
      imported++;
    }
    // Refresh Google-origin colors without replacing locally modified event details.
    for (const [localId, link] of Object.entries(googleLinks)) {
      if (link.calendarId !== cal) continue;
      const local = items.find((x) => x.id === localId);
      const remoteEvent = byId.get(link.eventId);
      if (!local || !remoteEvent || remoteEvent.status === "cancelled") continue;
      if (
        !local.googleImported &&
        !("googleOriginalColor" in local) &&
        JSON.stringify(googleEventFromItem(local)) === link.localHash
      )
        local.googleImported = true;
      if (JSON.stringify(googleEventFromItem(local)) === link.localHash) {
        const fresh = localFromGoogle(remoteEvent, cal);
        if (!fresh) continue;
        Object.assign(local, {
          title: fresh.title,
          date: fresh.date,
          start: fresh.start,
          duration: fresh.duration,
          allDay: fresh.allDay,
          endDateExclusive: fresh.endDateExclusive,
          notes: fresh.notes,
          location: fresh.location,
        });
        if (local.googleImported) {
          local.googleOriginalColor = googleColorOf(remoteEvent, cal);
          local.googleOriginalColorId = remoteEvent.colorId || null;
        }
        // Keep original category for imported items; the Google color is rendered independently.
        link.etag = remoteEvent.etag;
        link.localHash = JSON.stringify(googleEventFromItem(local));
      }
    }
    saveGoogleLinks();
    persist();
    render();
    gStatus(`Agenda Google actualisé : ${imported} nouveau(x) rendez-vous.`);
  } catch (e) {
    saveGoogleLinks();
    persist();
    render();
    gStatus("Actualisation interrompue : " + e.message);
  }
}
async function disconnectGoogle() {
  if (!window.tempoGoogleLoggedIn?.())
    return gStatus("Connecte d’abord ton compte Tempo avec le bouton ci-dessus.");
  try {
    await window.tempoGoogleCall({ action: "disconnect" });
    window.tempoGoogleClear();
    gStatus("Autorisation Google révoquée pour ce compte Tempo.");
  } catch (e) {
    gStatus(e.message);
  }
}
document.getElementById("googleClientId").value =
  "210183003682-n1mkgqu3i5enpt47rkpmi780o16i1162.apps.googleusercontent.com";
document.getElementById("googleClientId").readOnly = true;
