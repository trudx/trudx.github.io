export const MCP_OAUTH_SCOPE = "openid";
export const MCP_OAUTH_ROLE = "trudx_mcp_oauth";
export const MCP_TASK_PERMISSION = "tasks:manage";

export function mcpOAuthConfig(projectUrl: string, clientId: string, publicResource?: string) {
  const origin = new URL(projectUrl).origin;
  const endpoint = `${origin}/functions/v1/mcp`;
  return {
    clientId,
    issuer: `${origin}/auth/v1`,
    resource: publicResource ?? `${endpoint}/oauth`,
    metadata: publicResource
      ? new URL("/.well-known/oauth-protected-resource", publicResource).href
      : `${endpoint}/.well-known/oauth-protected-resource`,
  };
}

export function mcpOAuthUser(
  claims: Record<string, unknown>,
  config: ReturnType<typeof mcpOAuthConfig>,
): string | null {
  const { aud, sub, exp } = claims;
  if (
    claims.iss !== config.issuer ||
    claims.client_id !== config.clientId ||
    claims.role !== MCP_OAUTH_ROLE ||
    claims.mcp_permission !== MCP_TASK_PERMISSION ||
    claims.is_anonymous !== false ||
    !(aud === config.resource || (Array.isArray(aud) && aud.includes(config.resource))) ||
    typeof exp !== "number" ||
    exp <= Date.now() / 1000 ||
    typeof sub !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sub)
  )
    return null;
  return sub;
}
