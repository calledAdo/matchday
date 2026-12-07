export function networkProfile(env: Record<string,string | undefined>) {
  const name = env.NETWORK ?? env.NEXT_PUBLIC_NETWORK ?? 'devnet';
  if (name !== 'devnet' && name !== 'mainnet') throw new Error('NETWORK must be devnet or mainnet');
  const dev = name === 'devnet';
  const programId = env.PROGRAM_ID || env.NEXT_PUBLIC_PROGRAM_ID || (dev && 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
  if (!programId) throw new Error('PROGRAM_ID is required on mainnet');
  return { name, programId, rpcUrl: env.SOLANA_RPC_URL || env.NEXT_PUBLIC_SOLANA_RPC_URL || (dev ? 'https://api.devnet.solana.com' : 'https://api.mainnet-beta.solana.com'),
    usdcMint: env.USDC_MINT || env.NEXT_PUBLIC_USDC_MINT || (dev ? '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ' : 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
    usdcDecimals:6, explorerCluster:dev ? 'devnet' : '', faucet:dev, gasDrip:dev, playMoney:dev,
    currency:dev ? 'mUSDC' : 'USDC', solflareNetwork:dev ? 'devnet' as const : 'mainnet-beta' as const };
}
export const network = networkProfile({NETWORK:process.env.NETWORK,NEXT_PUBLIC_NETWORK:process.env.NEXT_PUBLIC_NETWORK,
  PROGRAM_ID:process.env.PROGRAM_ID,NEXT_PUBLIC_PROGRAM_ID:process.env.NEXT_PUBLIC_PROGRAM_ID,
  SOLANA_RPC_URL:process.env.SOLANA_RPC_URL,NEXT_PUBLIC_SOLANA_RPC_URL:process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
  USDC_MINT:process.env.USDC_MINT,NEXT_PUBLIC_USDC_MINT:process.env.NEXT_PUBLIC_USDC_MINT});
