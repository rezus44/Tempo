function text(body, status) {
  return new Response(body, { status, headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff"
  } });
}

export async function report(request, url, key, send = fetch) {
  if (request.method !== "GET") return text("Utilisez GET.", 405);
  const token = request.headers.get("x-tempo-token");
  const denied = () => text("Accès refusé. Vérifiez le jeton du bilan.", 401);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return denied();
  try {
    const response = await send(url + "/rest/v1/rpc/tempo_bilan", {
      method: "POST", headers: {
        apikey: key, "Content-Type": "application/json", "x-tempo-token": token
      }, body: "{}", signal: AbortSignal.timeout(10000)
    });
    if (response.ok) {
      const result = await response.json();
      if (result === null) return denied();
      if (typeof result === "string" && result.length) return text(result, 200);
    }
  } catch {
    // No headers or task content in logs.
  }
  return text("Bilan indisponible. Réessayez plus tard.", 503);
}
