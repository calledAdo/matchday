import { expect,it } from 'vitest';
import { allocateFees } from './fees';
const opening={wallet:'curator',at:0n,change:25n};
it('allocates all three roles when the house opened the market',()=>{
  const rows=allocateFees(100n,'house','house',25n,10n,[{...opening,wallet:'house'}]);
  expect(rows.map(row=>[row.wallet,row.role,row.amount])).toEqual([['house','curator',50n],['house','house',10n],['house','lp',40n]]);
});
it('weights deposits by time and conserves every micro-unit',()=>{
  const rows=allocateFees(101n,'curator','house',25n,10n,[opening,{wallet:'other',at:5n,change:50n}]);
  expect(rows.map(row=>row.amount)).toEqual([50n,10n,21n,20n]);
});
it('redirects curator fees only when the opening principal drops early',()=>{
  for(const [at,expected] of [[9n,0n],[10n,50n]]) expect(allocateFees(100n,'curator','house',25n,10n,[opening,{...opening,change:-1n,at}])[0].amount).toBe(expected);
});
