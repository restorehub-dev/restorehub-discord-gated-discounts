import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkDiscount } from "../gate.js";

const config = JSON.parse(readFileSync(new URL("../discounts.example.json", import.meta.url)));
const mock = (body, init) => {
  const calls = [];
  const fetch = async (url, opts) => { calls.push({ url, opts }); return new Response(JSON.stringify(body), { status: 200, ...init }); };
  return { fetch, calls };
};
const opts = (fetch) => ({ apiKey: "rh_test", baseUrl: "https://mock.test/api/v1", fetch });

test("sends token, guild and all rule roles with bearer key", async () => {
  const { fetch, calls } = mock({ inGuild: true, roles: [], needsReconsent: false });
  await checkDiscount("jwt", config, opts(fetch));
  assert.equal(calls[0].url, "https://mock.test/api/v1/widget/membership");
  assert.equal(calls[0].opts.headers.authorization, "Bearer rh_test");
  assert.deepEqual(JSON.parse(calls[0].opts.body), {
    token: "jwt", guildId: config.guildId, match: "any",
    roleIds: ["111111111111111111", "222222222222222222", "333333333333333333"],
  });
});

test("picks the best matching rule", async () => {
  const r = await checkDiscount("jwt", config, opts(mock({ inGuild: true, roles: ["111111111111111111"] }).fetch));
  assert.deepEqual(r, { status: "ok", discount: { label: "Supporter", code: "SUPPORTER25", percent: 25 } });
  const vip = await checkDiscount("jwt", config, opts(mock({ inGuild: true, roles: ["222222222222222222", "333333333333333333"] }).fetch));
  assert.equal(vip.discount.code, "VIP40");
  const half = await checkDiscount("jwt", config, opts(mock({ inGuild: true, roles: ["222222222222222222"] }).fetch));
  assert.equal(half.discount.code, "DISCORD10");
});

test("roles null (no guilds.members.read) only unlocks membership rules", async () => {
  const r = await checkDiscount("jwt", config, opts(mock({ inGuild: true, roles: null, matched: null }).fetch));
  assert.equal(r.discount.code, "DISCORD10");
});

test("not in guild gets nothing", async () => {
  assert.deepEqual(await checkDiscount("jwt", config, opts(mock({ inGuild: false, roles: null }).fetch)), { status: "none" });
});

test("needsReconsent returns reconsentUrl", async () => {
  const r = await checkDiscount("jwt", config, opts(mock({ inGuild: false, needsReconsent: true, reconsentUrl: "https://restorehub.net/r/x" }).fetch));
  assert.deepEqual(r, { status: "reconsent", reconsentUrl: "https://restorehub.net/r/x" });
});

test("429 surfaces Retry-After", async () => {
  const r = await checkDiscount("jwt", config, opts(mock({ error: "slow" }, { status: 429, headers: { "retry-after": "12" } }).fetch));
  assert.deepEqual(r, { status: "rate_limited", retryAfter: 12 });
});

test("403 missing scope is an error", async () => {
  const r = await checkDiscount("jwt", config, opts(mock({ error: "Missing scope", details: { requiredScope: "members:read" } }, { status: 403 }).fetch));
  assert.equal(r.status, "error");
  assert.equal(r.httpStatus, 403);
});
