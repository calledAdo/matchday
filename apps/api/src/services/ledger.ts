import { lockForLedger as sqlLockForLedger } from "../db/queries/markets";
import { ledgerEvents as sqlLedgerEvents } from "../db/queries/lp_events";
import { creatorFees as sqlCreatorFees } from "../db/queries/trades";
import { deleteForMarket as sqlDeleteForMarket, insertAccrual as sqlInsertAccrual } from "../db/queries/fee_accruals";
import { config } from "../config";
import { db } from '../db/pool';
import { allocateFees } from '@matchday/core/fees/fees';
import { usdcToRaw } from '@matchday/chain/units';
import { keeperAddress } from '../keeper/keeper';

export async function computeLedger(market:string) {
  const client=await db.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const row=(await client.query(sqlLockForLedger,[market])).rows[0];
    if(!row) throw new Error('Unknown market');
    const house=config.TREASURY||keeperAddress().toBase58();
    const events=(await client.query(sqlLedgerEvents,[market])).rows;
    const total=(await client.query(sqlCreatorFees,[market])).rows[0].total;
    const accruals=allocateFees(usdcToRaw(total),row.created_by??house,house,usdcToRaw(row.registry.seedUsdc),BigInt(row.end_ts),events.map(event=>{
      const raw=usdcToRaw(event.usdc);
      if(event.kind==='withdraw' && raw===0n && BigInt(event.ts)<BigInt(row.end_ts)) throw new Error('Withdrawal principal unavailable');
      return {wallet:event.wallet,at:BigInt(event.ts),change:event.kind==='withdraw'?-raw:raw};
    }));
    if(row.resolved_side){
      await client.query(sqlDeleteForMarket,[market]);
      for(const accrual of accruals) await client.query(sqlInsertAccrual,[market,accrual.wallet,accrual.role,accrual.amount.toString()]);
    }
    await client.query('COMMIT');
    return accruals.map(accrual=>({...accrual,amount:accrual.amount.toString()}));
  } finally {await client.query('ROLLBACK'); client.release();}
}
