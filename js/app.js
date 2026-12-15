read();
if (storageReady) {
  initNotificationSettings();
  render();
  setInterval(reminders, 30000);
}

(function () {
  const out = () => document.getElementById("tempoDiagnostics");
  window.tempoReport = function (message) {
    if (out()) out().textContent = message;
  };
  window.addEventListener("error", (e) =>
    window.tempoReport(
      "Erreur JavaScript : " +
        (e.message || "inconnue") +
        " — " +
        (e.filename || "") +
        ":" +
        (e.lineno || ""),
    ),
  );
  window.addEventListener("unhandledrejection", (e) =>
    window.tempoReport("Erreur asynchrone : " + String(e.reason?.message || e.reason)),
  );
  window.tempoCheck = function () {
    const id = document.getElementById("googleClientId")?.value.trim() || "";
    const lib = !!window.google?.accounts?.oauth2;
    const fn = typeof window.connectGoogle === "function";
    const origin = location.origin;
    window.tempoReport(
      "Version " +
        TEMPO_VERSION +
        " | Origine : " +
        origin +
        " | Module Tempo : " +
        (fn ? "chargé" : "absent") +
        " | Bibliothèque Google : " +
        (lib ? "chargée" : "absente") +
        " | ID client : " +
        (id.endsWith(".apps.googleusercontent.com") ? "format valide" : "format invalide ou vide") +
        " | HTTPS : " +
        (location.protocol === "https:" ? "oui" : "non"),
    );
  };
  window.addEventListener("load", () => setTimeout(window.tempoCheck, 500));
})();
