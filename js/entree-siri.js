// Remove the fragment before external libraries load. No credential in the link.
(() => {
  let pending;
  function receive() {
    const match = /^#siri=(tache|rdv)&texte=(.*)$/.exec(location.hash);
    if (!match) return;
    history.replaceState(null, "", location.pathname + location.search);
    try {
      const text = decodeURIComponent(match[2].replace(/\+/g, " ")).trim();
      if (!text || text.length > 1000 || /[\x00-\x1f]/.test(text)) throw Error();
      pending = { task: match[1] === "tache", text };
    } catch {
      pending = { error: true };
    }
    window.dispatchEvent(new Event("tempo-dictation"));
  }
  window.takeDictation = () => {
    const value = pending;
    pending = null;
    return value;
  };
  receive();
  window.addEventListener("hashchange", receive);
})();
