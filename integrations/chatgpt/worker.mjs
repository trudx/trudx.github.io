const forwardedHeaders = [
  "accept",
  "authorization",
  "content-type",
  "mcp-protocol-version",
  "mcp-session-id",
  "origin",
];

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === "/.well-known/openai-apps-challenge" && request.method === "GET") {
      if (!env.OPENAI_APPS_CHALLENGE) return new Response(null, { status: 404 });
      return new Response(env.OPENAI_APPS_CHALLENGE, {
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
      });
    }

    const upstream = new URL("/functions/v1/mcp/", env.SUPABASE_URL);
    if (pathname === "/.well-known/oauth-protected-resource") {
      upstream.pathname += ".well-known/oauth-protected-resource";
    } else if (pathname === "/mcp") {
      upstream.pathname += "oauth";
    } else {
      return new Response(null, { status: 404 });
    }

    const headers = new Headers();
    for (const name of forwardedHeaders) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    return fetch(upstream, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
    });
  },
};
