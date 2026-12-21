import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createHash, randomUUID } from "node:crypto";
import { getUser, handleAuth } from "./hanzpo-auth";
import type { Database } from "./store/sql";

interface Account {
  id: string;
  displayName: string;
  anonymous: boolean;
}

const lifetime = 30 * 86400;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const secure = (c: Context) => new URL(c.req.url).protocol === "https:";
const cookie = (c: Context) => secure(c) ? "__Host-dogfight_guest" : "dogfight_guest";

export function installAccounts(app: Hono, db: Database, shared: boolean) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guests (token_hash TEXT PRIMARY KEY, id TEXT UNIQUE, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS guest_expiry ON guests(expires);
    CREATE TABLE IF NOT EXISTS pilots (subject_hash TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL);
  `);

  function guest(c: Context): Account | undefined {
    const token = getCookie(c, cookie(c));
    if (!token) return;
    const row = db.prepare("SELECT id FROM guests WHERE token_hash = ? AND expires > ?").get(hash(token), Date.now());
    if (row) return { id: String(row.id), displayName: "Guest", anonymous: true };
  }

  function clearGuest(c: Context) {
    const token = getCookie(c, cookie(c));
    if (!token) return;
    db.prepare("DELETE FROM guests WHERE token_hash = ?").run(hash(token));
    deleteCookie(c, cookie(c), { path: "/", secure: secure(c) });
  }

  // Only the app's random pilot ID is visible in public match records.
  async function accountFor(c: Context): Promise<Account | undefined> {
    const user = await getUser(c.req.raw);
    const previous = guest(c);
    if (!user) return previous;
    const key = hash(user.sub);
    const displayName = user.name?.trim().slice(0, 40) || "Pilot";
    const known = db.prepare("SELECT id FROM pilots WHERE subject_hash = ?").get(key);
    const id = known ? String(known.id) : previous?.id ?? randomUUID();
    if (!known) {
      db.atomic(() => {
        db.prepare("INSERT INTO pilots VALUES (?, ?)").run(key, id);
        if (previous) {
          db.prepare("UPDATE competitors SET provisional = 0, name = ? WHERE user_id = ?").run(displayName, id);
          db.prepare("DELETE FROM guests WHERE id = ?").run(id);
        }
      });
    }
    if (previous) clearGuest(c);
    return { id, displayName, anonymous: false };
  }

  app.use("/.auth/*", bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.text("Invalid callback", 413) }));
  app.all("/.auth/*", async (c) => (await handleAuth(c.req.raw)) ?? c.notFound());

  let nextCleanup = 0;
  app.use("/api/*", async (c, next) => {
    const origin = c.req.header("origin");
    if (c.req.method === "POST" && origin && origin !== new URL(c.req.url).origin &&
        (c.req.header("cookie") || c.req.path.startsWith("/api/auth/"))) {
      return c.json({ error: "Invalid origin" }, 403);
    }
    if (Date.now() >= nextCleanup) {
      db.prepare("DELETE FROM guests WHERE expires <= ?").run(Date.now());
      db.prepare("DELETE FROM live_matches WHERE created_at < ?").run(new Date(Date.now() - 7 * 86400000).toISOString());
      nextCleanup = Date.now() + 3600000;
    }
    c.header("Cache-Control", "private, no-store");
    await next();
  });

  app.get("/api/me", async (c) => c.json({ account: await accountFor(c) ?? null, sharedLeaderboard: shared }));
  app.post("/api/auth/guest", async (c) => {
    const existing = await accountFor(c);
    if (existing) return c.json({ account: existing });
    const token = randomUUID();
    const id = randomUUID();
    db.prepare("INSERT INTO guests VALUES (?, ?, ?)").run(hash(token), id, Date.now() + lifetime * 1000);
    setCookie(c, cookie(c), token, {
      httpOnly: true, sameSite: "Lax", path: "/", secure: secure(c), maxAge: lifetime,
    });
    return c.json({ account: { id, displayName: "Guest", anonymous: true } });
  });
  app.post("/api/signout", (c) => {
    clearGuest(c);
    return c.json({ ok: true });
  });
  return accountFor;
}
