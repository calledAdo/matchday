import { oldestMarket as sqlOldestMarket } from "../db/queries/markets";
import { partiallySignTransaction } from "../keeper/keeper";
import { createRequire } from 'node:module';
import { ComputeBudgetProgram, PublicKey, SystemProgram, Transaction,VersionedTransaction } from '@solana/web3.js';
import { getAssociatedTokenAddressSync } from '@solana/spl-token';
import { connection, readOnlyClient, usdcMint } from '@matchday/chain/client';
import { keeperAddress } from '../keeper/keeper';
import { network } from '@matchday/chain/network';
import { isDevnet } from './gas/policy';
import { db } from '../db/pool';
const { CU, deriveMarketVault, deriveMetadataPda, randomU48 } = createRequire(import.meta.url)('@pm-amm/sdk') as typeof import('@pm-amm/sdk');

const MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
/** Connection for value-moving server actions. Refuses to run if the RPC's chain doesn't match the configured NETWORK. */
export async function chainConnection() {
  const conn = connection();
  const genesis = await conn.getGenesisHash();
  const ok = network.name === 'devnet' ? isDevnet(genesis) : genesis === MAINNET_GENESIS_HASH;
  if (!ok) throw new Error(`RPC is not on ${network.name}`);
  return conn;
}

export async function buildPublication(owner:string, seed:bigint, name:string, endTs:number, initialPriceBps:number) {
  const conn = await chainConnection();
  const client = readOnlyClient(conn);
  const curator = new PublicKey(owner);
  const balance = await conn.getTokenAccountBalance(getAssociatedTokenAddressSync(usdcMint(),curator));
  if (seed > BigInt(balance.value.amount)) throw Object.assign(new Error('Insufficient collateral'),{statusCode:400});
  const keeper = keeperAddress();
  const marketId = randomU48();
  const market = client.marketPda(marketId);
  // Rent of an existing market's accounts is a floor for the quote; the simulation below measures the real spend.
  const sample = await db.query(sqlOldestMarket);
  let rents:number[] = [];
  if (sample.rows[0]) {
    const reference = new PublicKey(sample.rows[0].market_pda);
    const yes = client.yesMint(reference), no = client.noMint(reference);
    const accounts = await conn.getMultipleAccountsInfo([reference,yes,no,deriveMarketVault(client.program.programId,reference),deriveMetadataPda(yes),deriveMetadataPda(no)]);
    rents = await Promise.all(accounts.filter(account=>account!==null).map(account=>conn.getMinimumBalanceForRentExemption(account.data.length)));
  }
  const latest = await conn.getLatestBlockhash();
  const initialize=await client.ix.initializeMarket({authority:keeper,marketId,endTs,name,initialPriceBps});
  const compute=ComputeBudgetProgram.setComputeUnitLimit({units:CU.HEAVY});
  const probe=new Transaction({feePayer:keeper,...latest}).add(compute,initialize);
  const before=await conn.getBalanceAndContext(keeper);
  const simulated=await conn.simulateTransaction(new VersionedTransaction(probe.compileMessage()),{minContextSlot:before.context.slot,accounts:{encoding:'base64',addresses:[keeper.toBase58()]}});
  const after=simulated.value.accounts?.[0]?.lamports;
  if(simulated.value.err || after===undefined) throw new Error('Unable to simulate creation costs');
  const creationLamports=Math.max(rents.reduce((sum,rent)=>sum+rent,0),before.value-after)+5000;
  const tx = new Transaction({feePayer:curator,...latest}).add(ComputeBudgetProgram.setComputeUnitLimit({units:CU.HEAVY}));
  if (!keeper.equals(curator)) tx.add(SystemProgram.transfer({fromPubkey:curator,toPubkey:keeper,lamports:creationLamports}));
  tx.add(initialize,
    await client.ix.depositLiquidity({signer:curator,market,amount:seed}));
  partiallySignTransaction(tx);
  return {partial:tx.serialize({requireAllSignatures:false}),marketId,marketPda:market.toBase58(),creationLamports,...latest};
}
