import { normalize } from "./fr.mjs";

const outcomes = new Map([
  ["created", [201, "Tâche créée dans Tempo."]],
  ["duplicate", [200, "Demande déjà enregistrée."]],
  ["conflict", [409, "Identifiant déjà utilisé pour une autre demande."]],
  ["category", [422, "Vérifiez la typologie dans Tempo."]],
  ["invalid", [400, "Vérifiez les champs de la tâche."]],
  ["unconfirmed", [400, "Confirmation requise."]],
  ["unauthorized", [401, "Accès refusé."]],
  ["unavailable", [503, "Résultat incertain. Réessayez avec la même demande."]],
]);

// Only refine errors returned by the authenticated SQL validator.
function invalidMessage(t) {
  const dateOK = value => {
    if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value);
    return Number.isFinite(d.getTime()) && d.toISOString().startsWith(value);
  };
  if (typeof t.requestId !== "string" || !/^[a-zA-Z0-9_-]{16,80}$/.test(t.requestId))
    return "Champ requestId incorrect. Sélectionnez le résultat du hachage SHA256.";
  if (typeof t.title !== "string" || !t.title.trim() || t.title.trim().length > 200 || /[\x00-\x1f\x7f<>]/.test(t.title))
    return "Champ title incorrect. Dictez un titre de 1 à 200 caractères sur une ligne, sans chevrons.";
  if (!dateOK(t.date)) return "Champ date incorrect. Vérifiez que la clé date contient DateDebut au format yyyy-MM-dd.";
  if (typeof t.start !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.start))
    return "Champ start incorrect. Utilisez l’heure de début au format HH:mm, par exemple 14:00.";
  if (!Number.isInteger(t.duration) || t.duration < 5 || t.duration > 1440 || t.duration % 5)
    return "Champ duration incorrect. Indiquez un nombre de minutes de 5 à 1440, multiple de 5, par exemple 30.";
  if (typeof t.category !== "string" || !t.category.trim())
    return "Champ category incorrect. Sélectionnez la réponse à la question sur la typologie.";
  if (t.dueDate !== undefined && t.dueDate !== "" && !dateOK(t.dueDate))
    return "Champ dueDate incorrect. Dites aucune ou une date complète avec l’année.";
  return "Vérifiez les noms des huit champs JSON et retirez tout champ supplémentaire.";
}

function reply(code, detail) {
  const [status, message] = outcomes.get(code);
  return Response.json({ code, message: detail ?? message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function handle(request, url, key, send = fetch) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const token = request.headers.get("x-tempo-token");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return reply("unauthorized");
  let task;
  try {
    let body = "";
    for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
      body += chunk;
      if (body.length > 4096) return reply("invalid", "Requête trop longue. Vérifiez le contenu des champs JSON.");
    }
    task = JSON.parse(body);
  } catch {
    return reply("invalid", "Corps de la requête illisible. Sélectionnez JSON.");
  }
  if (task?.confirmed !== true) return reply("unconfirmed");
  // The guided iPhone shortcut uses SHA256 and asks for an explicit answer.
  // Keep the optional field for clients with other request ID formats.
  if (/^[0-9a-f]{64}$/i.test(task.requestId) &&
      (task.dueDate == null || (typeof task.dueDate === "string" && !task.dueDate.trim())))
    return reply("invalid", "Échéance absente. Reliez dueDate à la réponse sur l’échéance. Dites aucune pour ne pas en fixer.");
  normalize(task);
  try {
    const response = await send(url + "/rest/v1/rpc/siri_create_task", {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", "x-tempo-token": token },
      body: JSON.stringify({ task }),
      signal: AbortSignal.timeout(10000),
    });
    const code = response.ok && await response.json();
    if (code === "invalid") return reply(code, invalidMessage(task));
    if (code === "created") {
      const due = task.dueDate ? "Échéance le " + task.dueDate.split("-").reverse().join("/") : "Sans échéance";
      return reply(code, "Tâche créée dans Tempo. " + due + ".");
    }
    if (outcomes.has(code)) return reply(code);
  } catch {
    // Never log headers, task contents or upstream errors.
  }
  return reply("unavailable");
}
