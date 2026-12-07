"use client";
import { useWallet } from "./providers";
import { network } from '@matchday/chain/network';

export function WalletSwitcher() {
  const wallet = useWallet();
  const address = wallet.publicKey?.toBase58();
  const external = wallet.kind === "solflare" && !!address;
  return <div className="grid gap-2 py-2 text-sm">
    <div>{external ? "Solflare" : network.playMoney ? "Play wallet" : "Wallet"} <span className="chip">{network.name}</span></div>
    {address && <small title={address}>{address.slice(0, 4)}…{address.slice(-4)}</small>}
    <button className="btn" disabled={wallet.connecting} onClick={external ? wallet.disconnect : wallet.connect}>
      {external ? "Disconnect Solflare" : wallet.connecting ? "Connecting…" : "Connect Solflare"}
    </button>
    {!external && <a href="https://solflare.com" target="_blank" rel="noreferrer">Get Solflare ↗</a>}
    {wallet.status === "funding" && <small role="status">{network.playMoney?'Topping up play money…':'Loading balances…'}</small>}
    {wallet.connectError && <small role="alert">{wallet.connectError}</small>}
  </div>;
}
