import { existsSync } from "node:fs";
import { relative, resolve } from "node:path";
import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { scheduleBackgroundJobs } from "./agent/background";
import { chatRoute } from "./agent/chat-route";
import { scheduleNightlyBackup } from "./backup";
import { emitOnWrite, eventsRoute } from "./events";
import { scheduleReminders } from "./services/fridge/reminders";
import { scheduleMealReminders } from "./services/push/meals";
import { api } from "./routes";

const PORT = Number(process.env.PORT ?? 4173);
const dist = resolve(import.meta.dir, "../../dist");

const app = new Hono();

// live updates: every successful write tells the other browsers to refresh
app.use("/api/*", emitOnWrite);
app.route("/api/events", eventsRoute);

// the built script of the page being served: an open page compares it with its own (see src/client/lib/app-update.ts)
app.get("/api/version", async (c) => {
  const page = Bun.file(resolve(dist, "index.html"));
  const html = (await page.exists()) ? await page.text() : "";
  return c.json({ script: html.match(/<script type="module"[^>]* src="(\/assets\/[^"]+)"/)?.[1] ?? null });
});

app.route("/api/chat", chatRoute);
app.route("/api", api);
app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

// Built SPA with fallback to index.html (production; in dev Vite serves the client).
if (existsSync(dist)) {
  const root = relative(process.cwd(), dist) || ".";
  app.use("*", serveStatic({ root }));
  app.get("*", serveStatic({ root, path: "index.html" }));
}

scheduleNightlyBackup();
if (process.env.DB_PATH !== ":memory:") {
  scheduleReminders();
  scheduleMealReminders();
}
if (process.env.MEAL_PLANNER_BACKGROUND !== "off") scheduleBackgroundJobs();

// idleTimeout 0: a chat stream can stay silent for a long time while the agent runs a tool (Bun's default cuts it at 10 s).
export default { port: PORT, hostname: "127.0.0.1", idleTimeout: 0, fetch: app.fetch };
