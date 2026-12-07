"use client";
import { network } from '@matchday/chain/network';
import { useRef,useState } from 'react';
import Link from 'next/link';
import { useWallet } from './providers';
import { WalletSwitcher } from './wallet-switcher';
export function AccountMenu({balance,name}:{balance:string;name:string}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const wallet=useWallet();
  const address=wallet.kind === 'solflare' ? wallet.publicKey?.toBase58() : undefined;
  const [open,setOpen]=useState(false);
  function openMenu() {
    dialog.current?.showModal();
    setOpen(true);
  }
  async function selectWallet() {
    if (address || !(await wallet.connect())) openMenu();
  }
  return <div className="account-menu">
    <button className="chip account-balance" aria-label={`Account balance: ${balance} ${network.currency}`} aria-haspopup="dialog" aria-expanded={open} onClick={openMenu}>{balance} {network.currency} ▾</button>
    <button className="btn primary" onClick={selectWallet} disabled={wallet.connecting} aria-label={address?'Open Solflare wallet':undefined}>
      {address ? `${address.slice(0,4)}…${address.slice(-4)}` : wallet.connecting ? 'Connecting…' : 'Connect Solflare'}
    </button>
    <dialog className="sheet-in" ref={dialog} aria-label="Your account" onClose={()=>setOpen(false)} onClick={event=>{if(event.target===dialog.current){const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.current.close();}}}>
      <header className="row between"><h2>{name}</h2><button aria-label="Close account" onClick={()=>dialog.current?.close()}>×</button></header>
      <strong>{balance} {network.currency}</strong><WalletSwitcher/><span className="chip">{network.playMoney?'Devnet · play money':'Mainnet'}</span>
      <Link href="/me" onClick={()=>dialog.current?.close()}>Your bets →</Link><Link href="/me?tab=wallet" onClick={()=>dialog.current?.close()}>Wallet &amp; settings →</Link>
    </dialog></div>;
}
