/* Tempo cloud: per-item merge, persistent outbox, server-side unique notification claims. */
(() => {
  const url = "https://qpitmigaufpjmldyruok.supabase.co",
    key = "sb_publishable_hkpMjM0qReFGdh9udCQA0g_VRxq6vIL";
  const db = window.supabase?.createClient(url, key);
  const storage = "tempo-cloud-v45";
  if (!storageReady) return;
  let state;
  try {
    state = JSON.parse(localStorage.getItem(storage) ?? "null");
    if (state !== null) {
      for (const map of [state.base, state.pending]) {
        if (
          !isRecord(map) ||
          Object.entries(map).some(
            ([id, row]) =>
              !validId(id) ||
              !isRecord(row) ||
              (row.data !== null && (!validItem(row.data) || row.data.id !== id)),
          )
        )
          throw Error();
      }
      state.settingsPending ??= null;
    }
  } catch {
    $("cloudStatus").textContent = "État local illisible. Synchronisation suspendue.";
    return;
  }
  state = state || {
    owner: null,
    base: {},
    pending: {},
    settingsBase: null,
    settingsPending: null,
    last: null,
  };
  let user = null,
    busy = false,
    applying = false,
    timer,
    ready = false,
    rerun = false;

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const canonical = (x) =>
    Array.isArray(x)
      ? x.map(canonical)
      : x && typeof x === "object"
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((k) => [k, canonical(x[k])]),
          )
        : x;
  const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
  const current = () =>
    Object.fromEntries(items.filter((i) => i.destination === "internal").map((i) => [i.id, clone(i)]));
  const prefs = () => ({ categories: clone(categories), notifications: notificationSettings() });
  function save() {
    writeChanged(storage, state);
  }
  function status(msg) {
    $("cloudStatus").textContent =
      msg +
      " · " +
      Object.keys(state.pending).length +
      " élément(s) en attente" +
      (state.last ? " · Dernière synchro : " + new Date(state.last).toLocaleString("fr-FR") : "");
  }
  function capture(removedId) {
    if (applying || !ready) return;
    const now = current();
    for (const id of new Set([
      ...Object.keys(now),
      ...Object.keys(state.base),
      ...Object.keys(state.pending),
    ])) {
      const old = state.base[id]?.data ?? null;
      const val = now[id] ?? null;
      // An absent local row is never evidence of deletion.
      if (!val && id !== removedId) continue;
      const pending = state.pending[id];
      if (pending && equal(pending.data, val)) continue;
      if (!pending && equal(old, val)) continue;
      if (!busy && equal(old, val)) {
        delete state.pending[id];
        continue;
      }
      state.pending[id] = {
        data: val,
        ...(val === null ? { explicitRemoval: true } : {}),
        base: pending ? pending.base : (state.base[id]?.updated_at ?? null),
      };
    }
    capturePrefs();
    save();
    if (busy) rerun = true;
    clearTimeout(timer);
    timer = setTimeout(sync, 400);
  }
  function capturePrefs() {
    const p = prefs();
    const prior = state.settingsPending;
    if (equal(p, prior?.data ?? state.settingsBase?.data)) return;
    state.settingsPending = {
      data: p,
      base: prior ? prior.base : (state.settingsBase?.updated_at ?? null),
      original:
        prior?.original ?? clone(state.settingsBase?.data ?? { categories: [], notifications: {} }),
    };
  }
  window.tempoCloudSettingsChanged = () => {
    if (applying || !ready) return;
    capturePrefs();
    save();
    if (busy) rerun = true;
    clearTimeout(timer);
    timer = setTimeout(sync, 100);
  };
  function mergePrefs(original, local, remote) {
    const old = new Map((original?.categories || []).map((c) => [c.id, c]));
    const next = new Map((local.categories || []).map((c) => [c.id, c]));
    const result = new Map((remote?.categories || []).map((c) => [c.id, c]));
    for (const [id, c] of old) if (!next.has(id)) result.delete(id);
    for (const [id, c] of next) if (!equal(c, old.get(id))) result.set(id, c);
    const notifications = { ...remote?.notifications };
    for (const k of new Set([
      ...Object.keys(original?.notifications || {}),
      ...Object.keys(local.notifications || {}),
    ]))
      if (!equal(original?.notifications?.[k], local.notifications?.[k])) {
        if (Object.hasOwn(local.notifications || {}, k)) notifications[k] = local.notifications[k];
        else delete notifications[k];
      }
    return { categories: [...result.values()], notifications };
  }

  function mergeFields(original, local, remote) {
    if (!original || !local || !remote) return null;
    const result = { ...remote };
    for (const k of new Set([...Object.keys(original), ...Object.keys(local)])) {
      if (equal(original[k], local[k])) continue;
      if (!equal(remote[k], original[k]) && !equal(remote[k], local[k])) return null;
      if (Object.hasOwn(local, k)) result[k] = local[k];
      else delete result[k];
    }
    return result;
  }
  let fullRead = 0;
  const fail = (e) => {
    if (e) throw Error(e.message || String(e));
  };
  async function sync(light = false) {
    if (!ready || !user || !navigator.onLine) return;
    if (busy) {
      rerun = true;
      return;
    }
    busy = true;
    rerun = false;
    status("Synchronisation…");
    try {
      const uid = user.id;
      const metadata =
        light === true &&
        Date.now() - fullRead < 60000 &&
        !Object.keys(state.pending).length &&
        !state.settingsPending;
      let rows = [],
        offset = 0;
      while (true) {
        const r = await db
          .from("tempo_items")
          .select(metadata ? "item_id,updated_at,deleted" : "*")
          .eq("user_id", uid)
          .order("item_id")
          .range(offset, offset + 499);
        fail(r.error);
        rows.push(...r.data);
        if (r.data.length < 500) break;
        offset += 500;
      }
      if (metadata) {
        if (
          rows.length !== Object.keys(state.base).length ||
          rows.some(
            (r) =>
              !state.base[r.item_id] ||
              state.base[r.item_id].updated_at !== r.updated_at ||
              !!r.deleted !== (state.base[r.item_id].data === null),
          )
        ) {
          rerun = true;
          return;
        }
        for (const r of rows) r.data = state.base[r.item_id].data;
      }
      if (
        rows.some(
          (r) => !validId(r.item_id) || (!r.deleted && (!validItem(r.data) || r.data.id !== r.item_id)),
        )
      )
        throw Error("Données distantes invalides");
      const remote = Object.fromEntries(rows.map((r) => [r.item_id, r]));
      const sr = await db.from("tempo_settings").select("*").eq("user_id", uid).maybeSingle();
      fail(sr.error);
      if (sr.data?.data?.categories && !validList(sr.data.data.categories, validCategory))
        throw Error("Typologies distantes invalides");
      if (
        metadata &&
        !Object.keys(state.pending).length &&
        !state.settingsPending &&
        sr.data?.updated_at === state.settingsBase?.updated_at
      ) {
        status("Connecté · synchronisé");
        return;
      }
      if (!metadata) fullRead = Date.now();
      // First device import: merge distinct IDs, prefer existing cloud settings unless explicitly changed later.
      if (!state.owner) {
        state.owner = uid;
        for (const [id, val] of Object.entries(current()))
          if (!remote[id]) state.pending[id] = { data: val, base: null };
          else delete state.pending[id];
        if (sr.data) state.settingsPending = null;
        else state.settingsPending = { data: prefs(), base: null };
        save();
      }
      for (const [id, p] of Object.entries(clone(state.pending))) {
        const r = remote[id];
        // Older versions could queue removals after a failed local read.
        if (p.data === null && !p.explicitRemoval && r && !r.deleted) {
          if (
            !confirm(
              "Ancienne suppression en attente. Confirmer la suppression de « " +
                r.data.title +
                " » ? Annuler conserve la tâche.",
            )
          ) {
            delete state.pending[id];
            continue;
          }
        }
        if (!equal(state.pending[id], p)) continue;
        if ((r?.updated_at ?? null) !== p.base) {
          const merged =
            !r?.deleted &&
            state.base[id]?.updated_at === p.base &&
            mergeFields(state.base[id]?.data, p.data, r?.data);
          if (merged) {
            p.data = merged;
            state.pending[id] = clone(p);
          } else if (
            !confirm(
              "Conflit sur « " +
                (p.data?.title || r?.data?.title || id) +
                " ». OK : garder la version de cet appareil. Annuler : garder la version en ligne.",
            )
          ) {
            if (equal(state.pending[id], p)) delete state.pending[id];
            continue;
          }
        }
        const row = {
          user_id: uid,
          item_id: id,
          data: p.data || {},
          deleted: p.data === null,
          updated_at: new Date().toISOString(),
        };
        let q = r
          ? db
              .from("tempo_items")
              .update(row)
              .eq("user_id", uid)
              .eq("item_id", id)
              .eq("updated_at", r.updated_at)
          : db.from("tempo_items").insert(row);
        const res = await q.select().single();
        fail(res.error);
        remote[id] = res.data;
        state.base[id] = {
          data: res.data.deleted ? null : res.data.data,
          updated_at: res.data.updated_at,
        };
        if (equal(state.pending[id], p)) delete state.pending[id];
        else if (state.pending[id]) state.pending[id].base = res.data.updated_at;
      }
      let settings = sr.data;
      const sp = clone(state.settingsPending);
      if (sp) {
        const data =
          (settings?.updated_at ?? null) === sp.base
            ? sp.data
            : mergePrefs(sp.original ?? state.settingsBase?.data, sp.data, settings?.data);
        const row = { user_id: uid, data, updated_at: new Date().toISOString() };
        const res = await (
          settings
            ? db
                .from("tempo_settings")
                .update(row)
                .eq("user_id", uid)
                .eq("updated_at", settings.updated_at)
            : db.from("tempo_settings").insert(row)
        )
          .select()
          .single();
        fail(res.error);
        settings = res.data;
        if (equal(state.settingsPending, sp)) state.settingsPending = null;
        else if (state.settingsPending) {
          state.settingsPending.data = mergePrefs(sp.data, state.settingsPending.data, settings.data);
          state.settingsPending.base = settings.updated_at;
          state.settingsPending.original = clone(settings.data);
          rerun = true;
        }
        save();
      }
      const beforeItems = current(),
        beforePrefs = prefs();
      applying = true;
      state.base = Object.fromEntries(
        Object.entries(remote).map(([id, r]) => [
          id,
          { data: r.deleted ? null : r.data, updated_at: r.updated_at },
        ]),
      );
      const merged = Object.fromEntries(
        Object.entries(state.base)
          .filter(([id, r]) => r.data)
          .map(([id, r]) => [id, clone(r.data)]),
      );
      for (const [id, p] of Object.entries(state.pending)) {
        if (p.data) merged[id] = clone(p.data);
        else delete merged[id];
      }
      items = [...items.filter((i) => i.destination !== "internal"), ...Object.values(merged)];
      state.settingsBase = settings
        ? { data: clone(settings.data), updated_at: settings.updated_at }
        : null;
      const pref = state.settingsPending?.data || settings?.data;
      if (pref) {
        if (Array.isArray(pref.categories) && pref.categories.length)
          categories = clone(pref.categories);
        writeChanged(CKEY, categories);
        writeChanged(NOTIFY_SETTINGS_KEY, pref.notifications || {});
        if (!equal(beforePrefs.notifications, pref.notifications || {})) initNotificationSettings();
      }
      persist();
      if (!equal(beforeItems, current()) || !equal(beforePrefs, prefs())) {
        render();
        if ($("taskPanel").open) renderTaskPanel();
      }
      state.last = new Date().toISOString();
      save();
      status("Connecté · synchronisé");
    } catch (e) {
      status("Synchronisation non terminée : " + e.message);
    } finally {
      applying = false;
      busy = false;
      if (Object.keys(state.pending).length || state.settingsPending)
        status("Modifications en attente — utiliser Synchroniser");
      if (rerun) {
        clearTimeout(timer);
        timer = setTimeout(sync, 400);
      }
    }
  }
  window.voiceUser = async () => {
    if (!user || !navigator.onLine) throw Error("Connectez votre compte Tempo et vérifiez Internet.");
    const { data, error } = await db.auth.getUser();
    if (error || !user || data.user?.id !== user.id)
      throw Error("Session Tempo expirée. Reconnectez-vous.");
    const settings = await db.from("tempo_settings").select("data").eq("user_id", user.id).maybeSingle();
    fail(settings.error);
    if (!user || user.id !== data.user.id) throw Error("Compte déconnecté.");
    if (settings.data?.data?.notifications?.siri?.enabled === false)
      throw Error("Dictée désactivée sur ce compte.");
    return data.user.id;
  };
  window.insertVoiceTask = async (item, uid) => {
    if (user?.id !== uid || !validItem(item) || item.destination !== "internal")
      throw Error("Tâche ou session invalide.");
    const { error } = await db
      .from("tempo_items")
      .insert({
        user_id: uid,
        item_id: item.id,
        data: item,
        deleted: false,
        updated_at: new Date().toISOString(),
      });
    if (error?.code === "23505") throw Error("Tâche déjà enregistrée. Vérifiez le planning.");
    fail(error);
    await sync();
  };
  window.tempoGoogleLoggedIn = () => !!user;
  window.tempoGoogleCall = async (body) => {
    if (!user) throw Error("Connecte ton compte Tempo");
    const { data, error } = await db.auth.getSession();
    if (error || !data.session || data.session.user.id !== user.id) throw Error("Session Tempo absente");
    const r = await fetch(url + "/functions/v1/tempo-google", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error || "Erreur Google " + r.status);
    return result;
  };
  window.tempoCloudChanged = capture;
  window.tempoCloudSync = sync;
  window.tempoCloudLogin = async () => {
    if (!db) return status("Bibliothèque Supabase indisponible");
    const r = await db.auth.signInWithPassword({
      email: $("cloudEmail").value.trim(),
      password: $("cloudPassword").value,
    });
    $("cloudPassword").value = "";
    if (r.error) return status(r.error.message);
    await activate(r.data.user);
  };
  async function activate(u) {
    if (state.owner && state.owner !== u.id) {
      await db.auth.signOut();
      return status("Cet appareil est associé à un autre compte.");
    }
    user = u;
    ready = true;
    $("cloudLogin").hidden = true;
    $("cloudLogout").hidden = false;
    await sync();
    window.tempoVoiceReady = true;
    window.dispatchEvent(new Event("tempo-connected"));
    void window.tempoGoogleResume?.();
  }
  window.tempoCloudLogout = async () => {
    if (!confirm("Déconnecter la synchronisation ? Les données locales restent sur cet appareil."))
      return;
    await db.auth.signOut();
    window.tempoVoiceReady = false;
    user = null;
    window.tempoGoogleClear?.();
    $("cloudLogin").hidden = false;
    $("cloudLogout").hidden = true;
    status("Déconnecté");
  };
  window.tempoCloudClaim = async (item, cycle) => {
    if (!state.owner && !user) return true;
    if (!user || !navigator.onLine)
      throw Error(
        "Connectez Tempo à Internet et à votre compte avant de terminer une tâche avec notification. Aucun e-mail envoyé.",
      );
    const r = await db.from("tempo_notifications").insert({
      user_id: user.id,
      notification_id: item.id + ":" + cycle,
      task_id: item.id,
      status: "pending",
    });
    if (r.error?.code === "23505") return false;
    fail(r.error);
    return true;
  };
  window.tempoCloudSent = async (item, cycle) => {
    if (user) {
      const r = await db
        .from("tempo_notifications")
        .update({ status: "sent", sent_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .eq("notification_id", item.id + ":" + cycle);
      fail(r.error);
    }
  };
  setInterval(() => {
    if (!document.hidden && user) sync(true);
  }, 5000);
  window.addEventListener("online", sync);
  window.addEventListener("focus", sync);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  (async () => {
    if (!db) {
      window.dispatchEvent(new Event("tempo-disconnected"));
      return status("Bibliothèque Supabase indisponible");
    }
    ready = true;
    if (state.owner) capture();
    const r = await db.auth.getSession();
    if (r.data.session) await activate(r.data.session.user);
    else {
      status("Connectez votre compte Tempo");
      window.dispatchEvent(new Event("tempo-disconnected"));
    }
  })();
})();
