import { timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import seed from "../seed.json" with { type: "json" };

let initialized;
async function initialize(sql) {
  await sql`CREATE TABLE IF NOT EXISTS sidequests (
    id integer PRIMARY KEY, revision integer NOT NULL, board jsonb NOT NULL
  )`;
  const initial = {
    ...seed,
    revision: 0,
    categories: [...new Set(seed.quests.map((q) => q.category))],
  };
  await sql`INSERT INTO sidequests VALUES (1,0,${JSON.stringify(initial)}::jsonb)
    ON CONFLICT (id) DO NOTHING`;
}

async function load(sql) {
  initialized ??= initialize(sql).catch((error) => {
    initialized = undefined;
    throw error;
  });
  await initialized;
  const [row] = await sql`SELECT board FROM sidequests WHERE id=1`;
  migrateDestinations(row.board);
  return row.board;
}

// Older boards and editors store visited places separately from the checklist.
function migrateDestinations(board) {
  for (const quest of board.quests) {
    if (!quest.visited) continue;
    quest.items ??= [];
    for (const name of quest.visited) {
      const item = quest.items.find(
        (i) => i.name.trim().toLowerCase() === name.trim().toLowerCase(),
      );
      if (item) item.done = true;
      else quest.items.push({ name, done: true });
    }
    delete quest.visited;
    if (quest.automatic) {
      quest.progress.completed = quest.items.filter((i) => i.done).length;
      quest.progress.total = quest.items.length;
    }
  }
}

function validDate(value) {
  if (value === undefined) return true;
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value))
    return false;
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function validate(data) {
  const nonempty = (s) => typeof s === "string" && s.trim();
  const strings = (a) => Array.isArray(a) && a.every(nonempty);
  const ids = new Set(data.quests.map((q) => q.id));
  if (!strings(data.categories) || ids.size !== data.quests.length)
    return false;
  for (const q of data.quests) {
    if (
      !/^[a-z0-9-]+$/.test(q.id) ||
      !nonempty(q.title) ||
      !validDate(q.date) ||
      (q.year !== undefined && (!Number.isInteger(q.year) || q.year < 1000 || q.year > 9999)) ||
      !data.categories.includes(q.category) ||
      !["Inspired", "Active", "Ongoing", "Realized"].includes(q.status) ||
      !strings(q.links ?? []) ||
      q.links?.some((id) => !ids.has(id) || id === q.id) ||
      ![true, false].includes(q.private ?? false)
    )
      return false;
    if (
      q.items &&
      !q.items.every(
        (i) =>
          nonempty(i.name) && validDate(i.date) && typeof i.done === "boolean",
      )
    )
      return false;
    const p = q.progress;
    if (q.automatic) {
      if (!q.items?.length) return false;
      q.progress = {
        label: p?.label,
        completed: q.items.filter((i) => i.done).length,
        total: q.items.length,
      };
    } else if (
      p &&
      (!Number.isSafeInteger(p.total) ||
        p.total < 1 ||
        !Number.isSafeInteger(p.completed) ||
        p.completed < 0 ||
        p.completed > p.total)
    )
      return false;
  }
  return data.profiles.every(
    (p) =>
      nonempty(p.name) &&
      nonempty(p.handle) &&
      /^https?:$/.test(new URL(p.url).protocol),
  );
}

function published(board) {
  const quests = board.quests.filter((q) => !q.private);
  const ids = new Set(quests.map((q) => q.id));
  return {
    profiles: board.profiles,
    quests: quests.map((q) => ({
      ...q,
      links: q.links?.filter((id) => ids.has(id)),
    })),
  };
}

export default async function handler(req, res) {
  try {
    await serve(req, res);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 503;
    res.end("Tracker unavailable. Please retry.");
  }
}

async function serve(req, res) {
  const { DATABASE_URL, TRACKER_PASSWORD } = process.env;
  const sql = neon(DATABASE_URL);
  const path = req.url.split("?")[0];
  function reply(status, body, type = "text/plain") {
    res.writeHead(status, {
      "Content-Type": type + "; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(body);
  }
  if (path === "/api/sidequests" && req.method === "GET") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    return reply(
      200,
      JSON.stringify(published(await load(sql))),
      "application/json",
    );
  }
  if (path === "/api/editor") {
    if (!TRACKER_PASSWORD) return reply(503, "Owner login unavailable");
    const auth = Buffer.from(
      "Basic " + Buffer.from("owner:" + TRACKER_PASSWORD).toString("base64"),
    );
    const provided = Buffer.from(req.headers.authorization ?? "");
    if (provided.length !== auth.length || !timingSafeEqual(provided, auth)) {
      res.setHeader(
        "WWW-Authenticate",
        'Basic realm="Side Quests", charset="UTF-8"',
      );
      return reply(401, "Sign in as owner");
    }
    if (req.method === "GET")
      return reply(200, JSON.stringify(await load(sql)), "application/json");
    if (
      req.method !== "PUT" ||
      req.headers["content-type"] !== "application/json" ||
      req.headers["x-editor"] !== "tracker"
    )
      return reply(403, "Invalid request");
    let next;
    try {
      next = req.body;
      if (typeof next === "string") next = JSON.parse(next);
      if (JSON.stringify(next).length > 1000000)
        return reply(413, "Board too large");
      migrateDestinations(next);
      if (!validate(next))
        return reply(400, "Check your fields, links and progress totals.");
    } catch {
      return reply(400, "Invalid board");
    }
    if (!Number.isSafeInteger(next.revision))
      return reply(400, "Invalid revision");
    const previous = next.revision;
    next.revision++;
    const rows =
      await sql`UPDATE sidequests SET revision=revision+1, board=${JSON.stringify(next)}::jsonb
      WHERE id=1 AND revision=${previous} RETURNING revision`;
    if (!rows.length)
      return reply(
        409,
        "Another device saved changes. Reload before editing again.",
      );
    return reply(200, JSON.stringify(next), "application/json");
  }
  reply(404, "Unknown endpoint");
}
