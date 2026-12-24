import { env } from "cloudflare:workers";
import { beforeEach } from "vitest";
import schema from "../schema.sql?raw";

// Every test starts from the real schema with nothing in it.
beforeEach(async () => {
  const statements = schema.replace(/--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
  await env.DB.batch([
    env.DB.prepare("DROP TABLE IF EXISTS entries"),
    env.DB.prepare("DROP TABLE IF EXISTS projects"),
    ...statements.map((s) => env.DB.prepare(s)),
  ]);
});
