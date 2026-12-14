import { handle } from "./handler.mjs";

Deno.serve((request) => handle(request, Deno.env.get("SUPABASE_URL"),
  Deno.env.get("SUPABASE_ANON_KEY")));
