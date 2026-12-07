'use client';
import { useSyncExternalStore, useRef } from 'react';
import { useWallet } from '../shell/providers';
import { markWallet, walletFlag } from '../wallet/first-run';
import { Feed } from '../curators/feed';


function subscribe(refresh: () => void) {
  window.addEventListener('matchday-first-run', refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener('matchday-first-run', refresh);
    window.removeEventListener('storage', refresh);
  };
}

export function HomeFeed() {
  const address = useWallet().publicKey?.toBase58();
  const stage = useSyncExternalStore(subscribe, () => {
    if (!address) return 'waiting';
    if (walletFlag(address, 'funded') && !walletFlag(address, 'acknowledged')) return 'funded';
    return 'home';
  }, () => 'waiting');
  return <>{stage === 'funded' && address && <div className="panel p-4 row between" role="status">Your play money is ready<button className="btn" onClick={() => markWallet(address, 'acknowledged')}>Got it</button></div>}<Feed/></>;
}

export function HowItWorks() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <><button className="chip" aria-label="How it works" onClick={() => dialog.current?.showModal()}>?</button>
    <dialog ref={dialog} className="help-dialog panel p-4" aria-labelledby="help-title"><h2 id="help-title">How it works</h2>
    <div className="onboarding-cards">{[
      ['01 / 47.6¢', 'Price = chance', '47.6¢ means a 47.6% chance that side wins. Prices move as people trade.'],
      ['02 / 1 share', 'Back a named side', 'Pick a side and check the quote. Each winning share pays 1.00 mUSDC.'],
      ['03 / 50%', 'Curators build and earn', 'Create a matchup and earn a share of its trading fees.'],
    ].map(([number, title, copy]) => <article key={title} className="panel"><span className="onboarding-number">{number}</span><h2>{title}</h2><p>{copy}</p></article>)}</div>
    <p className="panel p-4">Matchday uses devnet play money. It has no cash value.</p>
    <button className="btn" onClick={() => dialog.current?.close()}>Done</button></dialog></>;
}
