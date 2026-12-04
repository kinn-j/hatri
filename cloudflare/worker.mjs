// Phase 1: deliberately exposes no recipe or user data and performs no writes.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
    const reply = (data, status) => new Response(JSON.stringify(data), { status, headers });
    if (url.pathname !== "/health") return reply({error:"not_found"},404);
    if (request.method !== "GET") return reply({error:"method_not_allowed"},405);
    try {
      const row = await env.DB.prepare("SELECT 1 AS ok FROM catalogue_versions LIMIT 1").first();
      return reply({ok:true, catalogueInitialized: row !== null},200);
    } catch {
      return reply({ok:false},503);
    }
  }
};
