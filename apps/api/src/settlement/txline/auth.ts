import { signTransaction, signMessage } from "../../keeper/keeper";
import { config } from "../../config";
// TxLINE free-tier auth: guest JWT + on-chain `subscribe` (SOL fees only) + token activation. Node only.
import fs from "node:fs";
import path from "node:path";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction, type Connection } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, TXLINE } from "./config";

const TOKEN_FILE = config.TXLINE_TOKEN_PATH ?? path.join(process.cwd(), ".secrets", "txline.json");

export interface TxlineCreds {
  apiToken: string;
  wallet: string;
  subscribeTx: string;
  activatedAt: string;
}

export const loadCreds = (): TxlineCreds | null => {
  if (process.env.NODE_ENV === "test") return null;
  if (!config.TXLINE_TOKEN_PATH && !fs.existsSync(TOKEN_FILE)) {
    let dir = process.cwd();
    while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml")) && path.dirname(dir) !== dir) dir = path.dirname(dir);
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      try { return JSON.parse(fs.readFileSync(path.join(dir, ".secrets", "txline.json"), "utf8")) as TxlineCreds; } catch { return null; }
    }
  }
  try {
    return JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8")) as TxlineCreds;
  } catch {
    return null;
  }
};

function saveCreds(c: TxlineCreds) {
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true, mode: 0o700 });
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(c, null, 2), { mode: 0o600 });
}

export async function guestJwt(): Promise<string> {
  const r = await fetch(TXLINE.jwtUrl, { method: "POST" });
  if (!r.ok) throw new Error(`txline guest auth failed: ${r.status}`);
  return ((await r.json()) as { token: string }).token;
}

const pda = (seeds: Buffer[], program: PublicKey) => PublicKey.findProgramAddressSync(seeds, program)[0];
const ata = (owner: PublicKey, mint: PublicKey) =>
  PublicKey.findProgramAddressSync([owner.toBuffer(), new PublicKey(TOKEN_2022_PROGRAM_ID).toBuffer(), mint.toBuffer()], new PublicKey(ASSOCIATED_TOKEN_PROGRAM_ID))[0];

/** Free-tier subscribe + activate with the keeper wallet. Costs devnet SOL fees/rent only, no TxL. */
export async function subscribeAndActivate(conn: Connection, keeper: PublicKey, existingSubscribeTx?: string): Promise<TxlineCreds> {
  const program = new PublicKey(TXLINE.programId);
  const mint = new PublicKey(TXLINE.txlMint);
  const t22 = new PublicKey(TOKEN_2022_PROGRAM_ID);
  const atp = new PublicKey(ASSOCIATED_TOKEN_PROGRAM_ID);
  const userAta = ata(keeper, mint);
  const treasury = pda([Buffer.from("token_treasury_v2")], program);
  const vault = PublicKey.findProgramAddressSync([treasury.toBuffer(), t22.toBuffer(), mint.toBuffer()], atp)[0];
  const pricing = pda([Buffer.from("pricing_matrix")], program);

  let sig = existingSubscribeTx ?? "";
  if (!sig) {
  const tx = new Transaction();
  if (!(await conn.getAccountInfo(userAta))) {
    tx.add(new TransactionInstruction({
      programId: atp,
      keys: [
        { pubkey: keeper, isSigner: true, isWritable: true },
        { pubkey: userAta, isSigner: false, isWritable: true },
        { pubkey: keeper, isSigner: false, isWritable: false },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: t22, isSigner: false, isWritable: false },
      ],
      data: Buffer.alloc(0),
    }));
  }
  const data = Buffer.alloc(8 + 2 + 1);
  Buffer.from([254, 28, 191, 138, 156, 179, 183, 53]).copy(data, 0); // `subscribe` discriminator from the IDL
  data.writeUInt16LE(TXLINE.serviceLevel, 8);
  data.writeUInt8(TXLINE.weeks, 10);
  tx.add(new TransactionInstruction({
    programId: program,
    keys: [
      { pubkey: keeper, isSigner: true, isWritable: true },
      { pubkey: pricing, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: userAta, isSigner: false, isWritable: true },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: treasury, isSigner: false, isWritable: false },
      { pubkey: t22, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: atp, isSigner: false, isWritable: false },
    ],
    data,
  }));
  tx.feePayer = keeper;
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  signTransaction(tx);
  sig = await conn.sendRawTransaction(tx.serialize());
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  console.log(`txline subscribe tx: ${sig}`);
  }

  const jwt = await guestJwt();
  const message = new TextEncoder().encode(`${sig}::${jwt}`); // standard bundle: no leagues
  const walletSignature = Buffer.from(signMessage(message)).toString("base64");
  const r = await fetch(`${TXLINE.apiBase}/token/activate`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ txSig: sig, walletSignature, leagues: [] }),
  });
  if (!r.ok) throw new Error(`txline activation failed: ${r.status} ${await r.text()}`);
  const text = (await r.text()).trim();
  let apiToken = text; // the endpoint may return the bare token or JSON {token}
  if (text.startsWith("{") || text.startsWith('"')) {
    const j = JSON.parse(text) as { token?: string } | string;
    apiToken = typeof j === "string" ? j : (j.token ?? "");
  }
  if (!apiToken) throw new Error("txline activation returned no token");
  const creds: TxlineCreds = { apiToken, wallet: keeper.toBase58(), subscribeTx: sig, activatedAt: new Date().toISOString() };
  saveCreds(creds);
  return creds;
}

/** Some endpoints answer as JSON, others as Server-Sent-Event style lines ("data: {...}"). Both become JSON. */
export function parseBody<T>(text: string): T {
  const t = text.trim();
  if (!t.startsWith("data:")) return JSON.parse(t) as T;
  const items = t
    .split("\n")
    .filter((l) => l.startsWith("data:"))
    .map((l) => JSON.parse(l.slice(5).trim()));
  return items as unknown as T;
}

/** Authenticated GET with JWT renewal on 401. */
export class TxlineClient {
  private jwt = "";
  constructor(private apiToken: string) {}
  async get<T>(p: string, query: Record<string, string | number> = {}): Promise<T> {
    const url = new URL(`${TXLINE.apiBase}${p}`);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
    for (let attempt = 0; attempt < 5; attempt++) {
      if (!this.jwt) this.jwt = await guestJwt();
      const r = await fetch(url, { headers: { authorization: `Bearer ${this.jwt}`, "x-api-token": this.apiToken, "accept-encoding": "gzip" } });
      if (r.status === 401) {
        this.jwt = "";
        continue;
      }
      if (r.status >= 502 && r.status <= 504 && attempt < 4) {
        await new Promise((res) => setTimeout(res, 1500 * (attempt + 1))); // gateway hiccup: retry with backoff
        continue;
      }
      if (!r.ok) throw new Error(`txline ${p} -> ${r.status}: ${(await r.text()).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 120)}`);
      return parseBody<T>(await r.text());
    }
    throw new Error(`txline ${p}: auth kept failing`);
  }
}
