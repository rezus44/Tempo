import { report } from "./report.mjs";

Deno.serve(request => report(request, Deno.env.get("SUPABASE_URL"),
  Deno.env.get("SUPABASE_ANON_KEY")));
