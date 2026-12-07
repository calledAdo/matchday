export const FEE_PERCENT = {curator:50n, lp:40n, house:10n};
export interface LiquidityEvent {wallet:string; at:bigint; change:bigint}
export interface Accrual {wallet:string; role:'curator'|'lp'|'house'; amount:bigint}

export function allocateFees(total:bigint, curator:string, house:string, seed:bigint, end:bigint, events:LiquidityEvent[]):Accrual[] {
  if(total<0n || seed<=0n) throw new Error('Invalid ledger inputs');
  const balances=new Map<string,bigint>();
  const weights=new Map<string,bigint>();
  let forfeited=false;
  for(const event of events){
    if(event.at>=end) continue;
    const balance=(balances.get(event.wallet)??0n)+event.change;
    if(balance<0n) throw new Error('Incomplete LP history');
    balances.set(event.wallet,balance);
    if(event.wallet===curator && event.change<0n && balance<seed) forfeited=true;
    weights.set(event.wallet,(weights.get(event.wallet)??0n)+event.change*(end-event.at));
  }
  if(!balances.has(curator)) throw new Error('Opening deposit missing');
  const curatorFee=forfeited?0n:total*FEE_PERCENT.curator/100n;
  const houseFee=total*FEE_PERCENT.house/100n;
  const pool=total-houseFee-curatorFee;
  const weightTotal=[...weights.values()].reduce((sum,value)=>sum+value,0n);
  if(weightTotal<=0n) throw new Error('No liquidity history');
  const rows=[...weights].filter(([,weight])=>weight>0n).map(([wallet,weight])=>({wallet,role:'lp' as const,amount:pool*weight/weightTotal,remainder:pool*weight%weightTotal}));
  rows.sort((left,right)=>left.remainder===right.remainder?left.wallet.localeCompare(right.wallet):left.remainder>right.remainder?-1:1);
  const dust=pool-rows.reduce((sum,row)=>sum+row.amount,0n);
  for(let index=0;BigInt(index)<dust;index++) rows[index].amount++;
  return [{wallet:curator,role:'curator',amount:curatorFee},{wallet:house,role:'house',amount:houseFee},...rows.map(({wallet,role,amount})=>({wallet,role,amount}))];
}
