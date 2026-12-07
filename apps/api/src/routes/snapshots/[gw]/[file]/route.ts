import fs from "node:fs";
import path from "node:path";

import { SNAPSHOT_DIR } from "../../../../settlement/settle/snapshot";

/** Serves the pinned FPL snapshot a settlement proposal was computed from (so anyone can recompute and hash it). */
export async function GET(_req: Request, ctx: { params: Promise<{ gw: string; file: string }> }) {
  const { gw, file } = await ctx.params;
  if (!/^\d{1,2}$/.test(gw) || !/^[A-Za-z0-9._-]+\.json$/.test(file)) return Response.json({ error: "bad path" }, { status: 400 });
  const abs = path.join(SNAPSHOT_DIR, `gw${gw}`, file);
  if (!abs.startsWith(SNAPSHOT_DIR) || !fs.existsSync(abs)) return Response.json({ error: "not found" }, { status: 404 });
  return new Response(fs.readFileSync(abs, "utf8"), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
}
