import { config } from "../../config";
// Pins the exact FPL JSON an outcome was computed from: data/snapshots/gw{N}/{specId}.json + sha256.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const SNAPSHOT_DIR = config.SNAPSHOT_DIR ?? path.resolve(import.meta.dirname, "../../../test/fixtures/snapshots");

/** Deterministic JSON (sorted keys) so the same data always hashes the same. */
export function canonicalJson(v: unknown): string {
  const sort = (x: unknown): unknown => (Array.isArray(x) ? x.map(sort) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x as object).sort(([a], [b]) => a.localeCompare(b)).map(([k, val]) => [k, sort(val)])) : x);
  return JSON.stringify(sort(v), null, 2) + "\n";
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const safeName = (specId: string) => specId.replace(/[^a-zA-Z0-9._-]+/g, "_");

export function writeSnapshot(gw: number, specId: string, content: unknown, dir = SNAPSHOT_DIR): { file: string; sha256: string } {
  const text = canonicalJson(content);
  const abs = path.join(dir, `gw${gw}`, `${safeName(specId)}.json`);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
  return { file: path.relative(process.cwd(), abs), sha256: sha256(text) };
}
