import { expect, it } from 'vitest';
import { lpOwnership, lpTokens, redeemableValue } from './lp-value';

it('values the 100 mUSDC position with decoded residual shares', () => {
  const owner = lpOwnership(29583212673417116679419n, 32397962440523676679419n);
  expect(owner.fraction).toBeCloseTo(0.91312, 4);
  const fixed = 1n << 48n;
  const reserve = Math.round(100e6 / owner.fraction);
  expect(lpTokens(owner, reserve, 0n, 0).total / 1e6).toBeCloseTo(100, 5);
  expect(lpTokens(owner, reserve, fixed, 0).total / 1e6).toBeCloseTo(205.10068, 4);
});

it('values the settled 1,200 mUSDC deposit from the winning residual and respects the vault balance', () => {
  const owner = lpOwnership(356909077656798636387838n, 359723827423905196387838n);
  const yes = lpTokens(owner, 0, 283633398297847n - 15093982261805n, 3);
  const no = lpTokens(owner, 0, 279328912526892n - 15093982309220n, 0);
  expect(redeemableValue(yes.total, no.total, 0, 1200256111)).toBeCloseTo(1190.33, 2);
  expect(redeemableValue(yes.total, no.total, 0, 225000000)).toBe(225);
});
