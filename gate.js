// shortcut: plain fetch because @restorehub/sdk is not on npm yet; swap for the SDK once published.

/** Does this rule apply? roles === null means Discord didn't give us roles (no guilds.members.read). */
export function ruleMatches(rule, inGuild, roles) {
  if (!inGuild) return false;
  if (!rule.roleIds?.length) return true;
  if (!roles) return false;
  const has = (id) => roles.includes(id);
  return rule.match === "all" ? rule.roleIds.every(has) : rule.roleIds.some(has);
}

/**
 * Check a widget token against the discount config. Returns one of:
 * { status: "ok", discount } | { status: "none" } | { status: "reconsent", reconsentUrl }
 * | { status: "rate_limited", retryAfter } | { status: "error", httpStatus, error }
 */
export async function checkDiscount(token, config, { apiKey, baseUrl = "https://api.restorehub.net/api/v1", fetch = globalThis.fetch } = {}) {
  const roleIds = [...new Set(config.rules.flatMap((r) => r.roleIds ?? []))];
  const res = await fetch(`${baseUrl}/widget/membership`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    // One call for every role; rules are matched locally against the returned roles.
    body: JSON.stringify({ token, guildId: config.guildId, ...(roleIds.length && { roleIds, match: "any" }) }),
  });
  if (res.status === 429) return { status: "rate_limited", retryAfter: Number(res.headers.get("retry-after")) || 5 };
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { status: "error", httpStatus: res.status, error: body.error ?? "membership check failed" };
  if (body.needsReconsent) return { status: "reconsent", reconsentUrl: body.reconsentUrl };

  const best = config.rules
    .filter((r) => ruleMatches(r, body.inGuild, body.roles))
    .sort((a, b) => b.percent - a.percent)[0];
  return best ? { status: "ok", discount: { label: best.label, code: best.code, percent: best.percent } } : { status: "none" };
}
