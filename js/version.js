(async function checkVersion() {
  try {
    const r = await fetch("./version.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return;
    const v = await r.json();
    if (v.version && v.version !== TEMPO_VERSION && !document.getElementById("updateTempo")) {
      const b = document.createElement("button");
      b.id = "updateTempo";
      b.className = "primary";
      b.textContent = "Mettre à jour Tempo (" + v.version + ")";
      b.onclick = () => {
        const u = new URL(location.href);
        u.searchParams.set("v", v.version);
        location.replace(u.href);
      };
      document.querySelector(".header-actions").prepend(b);
    }
  } catch {}
})();
