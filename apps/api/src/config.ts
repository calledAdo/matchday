import { z } from "zod";

export const config = z.object({
  API_URL: z.url().default("http://127.0.0.1:4000"),
  CURATORS_OPEN: z.string().optional(),
  CURATOR_ALLOWLIST: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  HOST: z.string().default("127.0.0.1"),
  KEEPER_KEYPAIR_PATH: z.string().optional(),
  KEEPER_SECRET_JSON: z.string().optional(),
  MIN_CURATOR_SEED: z.string().regex(/^\d+(\.\d{1,6})?$/).default("25"),
  NETWORK: z.string().default("devnet"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  PROXY_SECRET: z.string().optional(),
  SNAPSHOT_DIR: z.string().optional(),
  TEST_KEY_OUT: z.string().optional(),
  TREASURY: z.string().optional(),
  TXLINE_PROOF_CACHE: z.string().optional(),
  TXLINE_TOKEN_PATH: z.string().optional(),
  WEB_ORIGIN: z.string().default("http://localhost:3160"),
}).parse(process.env);
