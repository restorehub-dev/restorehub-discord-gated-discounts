import express from "express";
import { readFileSync, existsSync } from "node:fs";
import { checkDiscount } from "./gate.js";

const config = JSON.parse(readFileSync(existsSync("discounts.json") ? "discounts.json" : "discounts.example.json", "utf8"));
const { RESTOREHUB_API_KEY: apiKey, RESTOREHUB_API_URL: baseUrl, RESTOREHUB_SERVER_SLUG: slug = "", PORT = 3000 } = process.env;
if (!apiKey) throw new Error("RESTOREHUB_API_KEY is required (scope members:read)");

const app = express();
app.use(express.json());
app.get("/config.js", (_req, res) => res.type("js").send(`window.SERVER_SLUG=${JSON.stringify(slug)};`));
app.use(express.static("public"));

// The browser only sends the widget token; membership and roles are checked server-side.
app.post("/api/discount", async (req, res) => {
  const { token } = req.body ?? {};
  if (typeof token !== "string" || !token) return res.status(400).json({ error: "token required" });
  const r = await checkDiscount(token, config, { apiKey, baseUrl });
  if (r.status === "rate_limited") return res.set("Retry-After", String(r.retryAfter)).status(429).json(r);
  if (r.status === "error") return res.status(r.httpStatus === 401 || r.httpStatus === 400 ? 401 : 502).json({ error: r.error });
  res.json(r);
});

app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
