# Discord-gated discounts with Restore Hub

[![ci](https://github.com/restorehub-dev/restorehub-discord-gated-discounts/actions/workflows/ci.yml/badge.svg)](https://github.com/restorehub-dev/restorehub-discord-gated-discounts/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Give discount codes to people who are in your Discord server, or who hold certain roles. Customers sign in with the [Restore Hub](https://restorehub.net) "Login with Discord" widget, and the server checks their membership live with `POST /api/v1/widget/membership`.

```
browser: RestoreHub.init/open -> widget token -> POST /api/discount
server:  POST https://api.restorehub.net/api/v1/widget/membership  (Bearer rh_..., scope members:read)
         { token, guildId, roleIds, match: "any" } -> { inGuild, roles, needsReconsent, reconsentUrl }
         -> best matching rule in discounts.json -> code
```

## Using Login with Restore Hub (OIDC) instead of the widget

The widget is deprecated. New sites should sign customers in with **Login with Restore Hub**, a standard OIDC
provider (issuer `https://api.restorehub.net/api/oauth2`, code + PKCE). See the
[Next.js quickstart](https://github.com/restorehub-dev/restorehub-nextjs-quickstart) for a working login.
The id_token's `sub` is the customer's Discord user id, so the gate needs only one change: send
`{ discordUserId: sub, guildId, roleIds, match }` instead of `{ token, ... }`, to
`POST /api/v1/members/membership` (the new path; `/widget/membership` is a deprecated alias). Take `sub` from your
server-side session, never from the browser. This repo's code still uses the widget flow below.

## Setup

1. In the Restore Hub dashboard, enable the widget for your server, add `http://localhost:3000` to **Allowed origins**, and turn on the **guilds.members.read** scope (`scopeGuildMembers`) if your rules use roles.
2. Create an API key with only the `members:read` scope.
3. Configure and run:

```bash
cp .env.example .env                       # RESTOREHUB_API_KEY, RESTOREHUB_SERVER_SLUG
cp discounts.example.json discounts.json   # your guild ID, role IDs and codes
npm install
npm start
```

## Rules (`discounts.json`)

```json
{
  "guildId": "987654321098765432",
  "rules": [
    { "label": "Server member", "roleIds": [], "code": "DISCORD10", "percent": 10 },
    { "label": "Supporter", "roleIds": ["111111111111111111"], "code": "SUPPORTER25", "percent": 25 },
    { "label": "Booster + VIP", "roleIds": ["222...", "333..."], "match": "all", "code": "VIP40", "percent": 40 }
  ]
}
```

- `roleIds: []` means "in the guild" is enough. `match` is `any` (default) or `all`.
- The highest `percent` among matching rules wins.
- `guildId` can be any guild, not only one connected to Restore Hub: the check uses the member's own Discord OAuth token.

## Edge cases handled

| API response | What the app does |
|---|---|
| `needsReconsent: true` | Shows a link to `reconsentUrl` so the user re-grants scopes (token revoked or role scope missing). Not an error, and not retried. |
| `roles: null` | The widget lacks `guilds.members.read`; only rules with no `roleIds` can match. |
| `429` + `Retry-After` | Passed through to the browser as `429` with `Retry-After`. |
| `401`/`403` | `403` with `details.requiredScope` means the key lacks `members:read`. Fix the key; the app returns `502`. |

## Tests

```bash
npm test   # node:test, gate.js against a mocked fetch
```

## Notes

- `@restorehub/sdk` isn't on npm yet, so `gate.js` uses plain `fetch`. Swap it in when it ships.
- Codes here are static per rule. For one-time codes, mint them in your store (Shopify, Stripe) inside `/api/discount` and remember who got one.
- Docs: https://restorehub.net/docs. Agent contract: https://restorehub.net/agents.md

MIT licensed.
