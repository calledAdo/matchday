// Devnet constants. No Node-only imports here: safe for browser and server.
import { network } from './network';
export const PROGRAM_ID = network.programId;
/** Devnet mock USDC (6 dp). The same program also exists on mainnet: never use a mainnet mint here. */
export const USDC_MINT = network.usdcMint;
export const USDC_DECIMALS = network.usdcDecimals;
export const DEFAULT_RPC_URL = network.rpcUrl;
export const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";

export const MIN_MARKET_DURATION_SECS = 300;
/** On-chain clock can differ from ours by seconds; anything we SEND must be >= MIN + this margin. */
export const DURATION_SAFETY_SECS = 60;
export const MIN_SEND_DURATION_SECS = MIN_MARKET_DURATION_SECS + DURATION_SAFETY_SECS;
export const MAX_NAME_BYTES = 64;
export const MIN_SOL_PER_MARKET = 0.05;

export const DEFAULT_SEED_USDC = { global: 250, league: 25 } as const;

export function rpcUrl(): string {
  if (typeof process === "undefined") return DEFAULT_RPC_URL;
  // server: SOLANA_RPC_URL; browser (inlined at build): NEXT_PUBLIC_SOLANA_RPC_URL
  return process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC_URL || DEFAULT_RPC_URL;
}

const cluster = network.explorerCluster ? `?cluster=${network.explorerCluster}` : '';
export const explorerTx = (sig: string) => `https://solscan.io/tx/${sig}${cluster}`;
export const explorerAccount = (addr: string) => `https://solscan.io/account/${addr}${cluster}`;
