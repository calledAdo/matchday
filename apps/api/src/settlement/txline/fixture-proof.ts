import { signTransaction } from "../../keeper/keeper";
// On-chain FIXTURE proof by read-only simulation of `validate_fixture` (no booking, no TxL).
// NOTE: this proves TxODDS published this fixture record under the on-chain daily root. It does NOT prove the
// final score: that needs `validateStatV4`, which requires a booked fixture (paid in TxL). See docs/tasks/T4.
import { createHash } from "node:crypto";
import { ComputeBudgetProgram, PublicKey, Transaction, TransactionInstruction, type Connection } from "@solana/web3.js";
import idl from "./idl/txoracle-devnet.json";
import { encodeStruct, encodeType } from "./borsh";
import { TXLINE } from "./config";
import type { TxlineClient } from "./auth";

export interface FixtureProofResult {
  validated: boolean;
  unitsConsumed: number | null;
  rootsPda: string;
  snapshotTs: number;
  note?: string;
}

interface ValidationResponse {
  snapshot: Record<string, unknown> & { Ts: number };
  summary: Record<string, unknown>;
  subTreeProof: Record<string, unknown>[];
  mainTreeProof: Record<string, unknown>[];
}

export async function simulateFixtureProof(client: TxlineClient, conn: Connection, payer: PublicKey, fixtureId: number, timestampMs: number): Promise<FixtureProofResult> {
  const v = await client.get<ValidationResponse>("/fixtures/validation", { fixtureId, timestamp: timestampMs });
  const program = new PublicKey(TXLINE.programId);
  const epochDay = Math.floor(v.snapshot.Ts / 86_400_000);
  const windowStart = Math.floor(epochDay / 10) * 10;
  const seed = Buffer.alloc(2);
  seed.writeUInt16LE(windowStart);
  const [rootsPda] = PublicKey.findProgramAddressSync([Buffer.from("ten_daily_fixtures_roots"), seed], program);

  const proofNode = (n: Record<string, unknown>) => encodeStruct(idl as never, "ProofNode", n);
  const vec = (items: Record<string, unknown>[]) => Buffer.concat([encodeType(idl as never, "u32", items.length), ...items.map(proofNode)]);
  const disc = createHash("sha256").update("global:validate_fixture").digest().subarray(0, 8);
  const data = Buffer.concat([
    disc,
    encodeStruct(idl as never, "Fixture", v.snapshot),
    encodeStruct(idl as never, "FixtureBatchSummary", v.summary),
    vec(v.subTreeProof),
    vec(v.mainTreeProof),
  ]);

  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    new TransactionInstruction({ programId: program, keys: [{ pubkey: rootsPda, isSigner: false, isWritable: false }], data }),
  );
  tx.feePayer = payer;
  tx.recentBlockhash = (await conn.getLatestBlockhash("confirmed")).blockhash;
  signTransaction(tx);
  const sim = await conn.simulateTransaction(tx);
  if (sim.value.err) return { validated: false, unitsConsumed: sim.value.unitsConsumed ?? null, rootsPda: rootsPda.toBase58(), snapshotTs: v.snapshot.Ts, note: `simulation error: ${JSON.stringify(sim.value.err)} ${(sim.value.logs ?? []).slice(-2).join(" | ")}` };
  const ret = sim.value.returnData?.data?.[0];
  const validated = ret ? Buffer.from(ret, "base64")[0] === 1 : false;
  return { validated, unitsConsumed: sim.value.unitsConsumed ?? null, rootsPda: rootsPda.toBase58(), snapshotTs: v.snapshot.Ts };
}
