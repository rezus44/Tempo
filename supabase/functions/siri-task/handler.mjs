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

function reply(code) {
  const [status, message] = outcomes.get(code);
  return Response.json({ code, message }, { status, headers: { "Cache-Control": "no-store" } });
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
      if (body.length > 4096) return reply("invalid");
    }
    task = JSON.parse(body);
  } catch {
    return reply("invalid");
  }
  if (task?.confirmed !== true) return reply("unconfirmed");
  try {
    const response = await send(url + "/rest/v1/rpc/siri_create_task", {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", "x-tempo-token": token },
      body: JSON.stringify({ task }),
      signal: AbortSignal.timeout(10000),
    });
    const code = response.ok && await response.json();
    if (outcomes.has(code)) return reply(code);
  } catch {
    // Never log headers, task contents or upstream errors.
  }
  return reply("unavailable");
}
