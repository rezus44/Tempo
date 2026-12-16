const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== "http://localhost") return route.abort();
      return route.fulfill({
        path: path.resolve("." + (u.pathname === "/" ? "/index.html" : u.pathname)),
      });
    });
    await page.addInitScript(() => {
      const task = {
        id: "test",
        destination: "internal",
        category: "pers",
        title: "Test",
        date: "2028-03-12",
        start: "09:00",
        duration: 30,
      };
      localStorage.setItem("tempo-items-v1", location.search === "?bad" ? "[" : JSON.stringify([task]));
      localStorage.setItem("tempo-filters-v1", "{");
      const base = {
        test: { data: task, updated_at: "a" },
        missing: { data: { ...task, id: "missing" }, updated_at: "a" },
      };
      localStorage.setItem(
        "tempo-cloud-v45",
        JSON.stringify({ owner: "me", base, pending: {}, settingsPending: null, settingsBase: null }),
      );
      window.rows = Object.entries(base).map(([item_id, r]) => ({ item_id, ...r, deleted: false }));
      window.calls = [];
      window.supabase = {
        createClient: () => ({
          auth: {
            getUser: async () => ({ data: { user: window.denied ? null : { id: "me" } } }),
            getSession: async () => ({ data: { session: { user: { id: "me" } } } }),
          },
          from(table) {
            let write;
            return {
              select(fields) {
                if (table === "tempo_items" && fields) calls.push(fields);
                return this;
              },
              eq() {
                return this;
              },
              order() {
                return this;
              },
              range: async () => ({ data: structuredClone(rows) }),
              maybeSingle: async () => ({
                data: window.disabledRemote
                  ? { data: { notifications: { siri: { enabled: false } } } }
                  : null,
              }),
              insert(row) {
                write = row;
                if (
                  table === "tempo_items" &&
                  !row.deleted &&
                  !rows.some((r) => r.item_id === row.item_id)
                )
                  rows.push(row);
                return this;
              },
              update(row) {
                write = row;
                return this;
              },
              single: async () => {
                if (table === "tempo_items") {
                  rows = rows.filter((r) => r.item_id !== write.item_id);
                  rows.push(write);
                }
                return { data: write };
              },
            };
          },
        }),
      };
    });
    await page.goto("http://localhost/");
    assert.deepEqual(errors, []);
    await page.waitForFunction(
      () => document.querySelector("#cloudStatus").textContent.includes("synchronisé"),
      null,
      { timeout: 3000 },
    );
    assert.deepEqual(await page.evaluate(() => items.map((i) => i.id)), ["test", "missing"]);
    await page.evaluate(async () => {
      for (const v of ["week", "month", "day"]) setView(v);
      openEditor("test");
      $("editor").close();
      await tempoCloudSync(true);
    });
    assert.equal(await page.evaluate(() => calls.at(-1)), "item_id,updated_at,deleted");
    assert.deepEqual(
      await page.evaluate(async () => {
        rows[0].data.notes = "distant";
        rows[0].updated_at = "b";
        items[0].completed = true;
        items[0].title = "local";
        persist();
        await tempoCloudSync();
        return [items[0].notes, items[0].title, items[0].completed];
      }),
      ["distant", "local", true],
    );
    assert.deepEqual(
      await page.evaluate(() => {
        const g = { ...items[0], id: "g", destination: "google-personal" };
        const o = {
          ...snapshot(),
          items: [g],
          googleLinks: { g: { calendarId: "agenda", eventId: "1" } },
        };
        applyImport(planImport(o).next);
        const copy = { ...g, id: "copy" };
        const again = planImport({ ...o, items: [copy], googleLinks: { copy: o.googleLinks.g } });
        const legacy = planImport({ ...o, items: [copy], version: 3 });
        return [
          items.length,
          again.next.items.length,
          legacy.unlinked,
          planImport({ ...o, items: [] }).next.items.length,
        ];
      }),
      [3, 3, 1, 3],
    );
    assert.equal(
      await page.evaluate(async () => {
        googleToken = "fake";
        googleExpires = Date.now() + 3600000;
        googleCalendars = [{ id: "agenda" }];
        gFetch = async () => ({
          items: ["1", "2", "2"].map((id) => ({
            id,
            summary: "test",
            start: { date: "2028-03-12" },
            end: { date: "2028-03-13" },
          })),
        });
        await readGoogleEvents("agenda");
        await readGoogleEvents("agenda");
        return items.filter((i) => i.destination === "google-personal").length;
      }),
      2,
    );
    await assert.rejects(
      page.evaluate(() => planImport({ ...snapshot(), items: [{}] })),
      /invalide/,
    );
    assert.equal(
      await page.evaluate(async () => {
        openEditor("test");
        removeItem();
        await tempoCloudSync();
        return rows.find((r) => r.item_id === "test").deleted;
      }),
      true,
    );
    assert.deepEqual(errors, []);
    page.setDefaultTimeout(4000);
    const dictate = async (kind, text) => {
      await page.evaluate(
        (hash) => (location.hash = hash),
        "siri=" + kind + "&texte=" + encodeURIComponent(text),
      );
      await page.waitForSelector("#voicePreview[open]");
      assert.equal(await page.evaluate(() => location.hash), "");
    };
    await dictate("tache", "<img src=x> demain à 9h, échéance vendredi");
    assert.equal(await page.locator("#voicePhrase img").count(), 0);
    assert.equal(await page.inputValue("#vStart"), "09:00");
    assert.equal(await page.inputValue("#vEnd"), "09:30");
    assert.equal(await page.inputValue("#vCategory"), "tempo-taches");
    await page.click("#vCancel");
    assert.equal(await page.evaluate(() => rows.length), 2);
    await dictate("tache", "Tester demain à 9h");
    await page.fill("#vTitle", "Titre corrigé");
    await page.click("#vSave");
    await page.waitForSelector("#voicePreview", { state: "hidden" });
    assert.equal(
      await page.evaluate(() => rows.filter((r) => r.data.title === "Titre corrigé").length),
      1,
    );
    await dictate("tache", "Titre corrigé demain à 9h");
    await page.click("#vSave");
    await page.waitForFunction(() => vNotice.textContent.includes("déjà"));
    await page.click("#vCancel");
    await page.evaluate(() => {
      googleCalendars = [
        { id: "work", summary: "Travail", accessRole: "writer" },
        { id: "readonly", summary: "Privé", accessRole: "reader" },
      ];
      dispatchEvent(new Event("tempo-agendas"));
      window.writes = [];
      window.role = "reader";
      gFetch = async (path, opts) => {
        if (path === "/users/me/calendarList/work") return { id: "work", accessRole: role };
        if (opts?.method === "POST") {
          writes.push(JSON.parse(opts.body));
          return { id: writes[0].id, etag: "1" };
        }
        throw Error("Requête inattendue");
      };
    });
    await dictate("rdv", "Réunion lundi de 10h à midi, typologie professionnel, agenda Travail");
    assert.equal(await page.inputValue("#vCalendar"), "work");
    assert.equal(await page.inputValue("#vCategory"), "pro");
    assert.equal(await page.inputValue("#vEnd"), "12:00");
    assert.equal(await page.locator("#vCalendar option").count(), 2);
    await page.click("#vSave");
    await page.waitForFunction(() => vNotice.textContent.includes("refusée"));
    assert.equal(await page.evaluate(() => writes.length), 0);
    await page.evaluate(() => (window.role = "writer"));
    await page.click("#vSave");
    await page.waitForSelector("#voicePreview", { state: "hidden" });
    assert.equal(await page.evaluate(() => writes.length), 1);
    await page.evaluate(() => openSettings("siri"));
    await page.fill("#voiceTaskMin", "55");
    await page.click("#voicePrefs button");
    await dictate("tache", "Courses dans deux heures");
    assert.equal(await page.inputValue("#vMinutes"), "55");
    await page.click("#vCancel");
    await page.uncheck("#voiceOn");
    await page.click("#voicePrefs button");
    await page.evaluate(() => (location.hash = "siri=tache&texte=interdit"));
    await page.waitForFunction(() => voiceStatus.textContent.includes("désactivée"));
    assert.equal(await page.isVisible("#voicePreview"), false);
    await page.evaluate(() => localStorage.clear());
    // Cold start, untrusted fragments, revoked sessions and revoked preferences.
    await page.goto("http://localhost/?cold#siri=tache&texte=Essai%20demain%20%C3%A0%209h");
    await page.waitForSelector("#voicePreview[open]");
    assert.equal(await page.inputValue("#vTitle"), "Essai");
    assert.equal(await page.evaluate(() => location.hash), "");
    await page.evaluate(() => (window.denied = true));
    await page.click("#vSave");
    await page.waitForFunction(() => vNotice.textContent.includes("expirée"));
    assert.equal(await page.evaluate(() => rows.length), 2);
    await page.evaluate(() => {
      window.denied = false;
      window.disabledRemote = true;
    });
    await page.click("#vSave");
    await page.waitForFunction(() => vNotice.textContent.includes("désactivée"));
    assert.equal(await page.evaluate(() => rows.length), 2);
    await page.click("#vCancel");
    await page.goto("http://localhost/?malformed#siri=rdv&texte=%ZZ");
    await page.waitForFunction(() => voiceStatus.textContent.includes("invalide"));
    assert.equal(await page.isVisible("#voicePreview"), false);
    await page.goto("http://localhost/?bad");
    assert.deepEqual(
      await page.evaluate(() => [localStorage.getItem(KEY), calls.length, document.body.inert]),
      ["[", 0, true],
    );
    assert.deepEqual(errors, []);
    console.log("OK interface, sauvegarde et synchronisation simulée");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
