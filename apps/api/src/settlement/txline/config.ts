// TxLINE (TxODDS) DEVNET config. Source: https://txline.txodds.com/documentation/quickstart (fetched 2026-12-03).
// Never mix hosts/networks: devnet RPC, devnet program, devnet API/JWT host.
export const TXLINE = {
  programId: "6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J",
  txlMint: "4Zao8ocPhmMgq7PdsYWyxvqySMGx7xb9cMftPMkEokRG", // Token-2022
  apiBase: "https://txline-dev.txodds.com/api",
  jwtUrl: "https://txline-dev.txodds.com/auth/guest/start",
  /** Free service level 1 (Premier League included, 120 s delay on devnet). No TxL payment needed. */
  serviceLevel: 1,
  weeks: 4,
} as const;

export const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const ASSOCIATED_TOKEN_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
