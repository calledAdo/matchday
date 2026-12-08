"use client";
import { ShareButton } from "../sharing/share-button";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Builder } from "../builder/builder";
import { usePoll } from "../shell/hooks";
import { useWallet } from '../shell/providers';
import { network } from '@matchday/chain/network';
import { useCentre } from "../shell/context";
import { Contest } from "../markets/contest";
import { SWATCHES } from "@matchday/core/curators/types";
import type { Submission } from "@matchday/core/curators/types";
import { formatUsdc } from '@matchday/chain/units';

type Tab = "matchups" | "create" | "mine";
const ink = (hex?: string) => SWATCHES.find((s) => s.hex.toLowerCase() === hex?.toLowerCase())?.ink ?? "#0A0F05";

/** Curator profile: header, tabs (Create / My matchups only for the owner), tab content. */
export function Profile({ id }: { id: string }) {
  const { gw, markets, following, follow, curators, ownerProfile, loading } = useCentre();
  const person = curators.find((c) => c.id === id);
  const own = ownerProfile?.id === id;
  const raw = useSearchParams().get("tab");
  const address=useWallet().publicKey;
  const earnings=usePoll<{claimableMicro:string}>(own&&address?`/api/wallets/${address}/earnings`:null);
  const tab: Tab = own && (raw === "create" || raw === "mine") ? raw : "matchups";
  const mine = usePoll<{ submissions: (Submission & {volume:string;creatorFee:string;share:string|null;withdrew:boolean})[] }>(`/api/matchups?gw=${gw}&curator=${encodeURIComponent(id)}`);

  if (!person) return <div className="empty"><p>{loading ? "Loading curator…" : "This curator doesn't exist."}</p></div>;

  const theirs = markets
    .filter((m) => (m.matchup?.curatorId ?? "matchday") === id)
    .sort((a, b) => Number(!!(a.resolved || a.live?.resolved)) - Number(!!(b.resolved || b.live?.resolved)));
  const tabs: [Tab, string][] = own ? [["matchups", "Matchups"], ["create", "Create"], ["mine", "My matchups"]] : [["matchups", "Matchups"]];
  const volume = theirs.every(market=>market.volume!=null) && !loading ? theirs.reduce((sum,market)=>sum+(market.volume??0),0) : null;
  const shares = mine.data?.submissions.filter(row=>row.share!=null);
  const fees = shares?.reduce((sum,row)=>sum+BigInt(row.share!),0n);
  const isFollowing = following.includes(id);

  return (
    <div className="profile">
      <header className="profile-head" style={{ ["--curator" as string]: person.avatar }}>
        <span className="profile-avatar" style={{ background: person.avatar, color: ink(person.avatar) }} aria-hidden>{person.initials}</span>
        <div className="profile-id">
          <p className="eyebrow muted">{own ? "Your curator page" : "Curator"}</p>
          <h1>{person.name}</h1>
          {person.bio ? <p className="profile-bio">{person.bio}</p> : own && <p className="profile-bio muted">No bio yet. Tell traders what kind of arguments you build.</p>}
          <p className="profile-stats"><span className="num">{theirs.length}</span> matchups · GW{gw}{volume!==null && ` · ${volume.toFixed(2)} ${network.currency} volume`}{shares?.length && fees!==undefined ? ` · ${Number(formatUsdc(fees)).toFixed(2)} ${network.currency} fees earned` : null}</p>
        </div>
        <div className="profile-actions">
          <ShareButton kind="curator" id={id} title={person.name}/>
          {own ? (
            <Link className="btn primary" href={`/c/${id}?tab=create`}>+ Create matchup</Link>
          ) : (
            <button className={`btn ${isFollowing ? "" : "primary"}`} aria-pressed={isFollowing} onClick={() => follow(id)}>{isFollowing ? "Following" : "Follow"}</button>
          )}
        </div>
      </header>

      {tabs.length > 1 && (
        <nav className="profile-tabs" aria-label="Profile sections">
          {tabs.map(([key, label]) => (
            <Link key={key} href={key === "matchups" ? `/c/${id}` : `/c/${id}?tab=${key}`} aria-current={tab === key ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
      )}

      <div className="profile-body">
        {tab === "create" && <Builder key={id} curatorId={id} embedded />}
        {tab === "mine" && (
          <section>
            <Link href="/me#earnings">{earnings.data?`${Number(formatUsdc(earnings.data.claimableMicro)).toFixed(2)} ${network.currency} claimable · `:''}View earnings</Link>
            {!mine.data ? <p className="muted">Loading your submissions…</p> : (() => {
              const rows = mine.data.submissions.filter((s) => s.curatorId === id);
              if (!rows.length) return <div className="empty"><p>No submissions this gameweek.</p><Link className="btn primary" href={`/c/${id}?tab=create`}>Create your first matchup</Link></div>;
              return <div className="mine-list">{rows.map((s) => {
                const m = markets.find((x) => x.specId === s.id);
                const status = s.status === "created" ? "live" : s.status;
                return (
                  <div className="mine-row" key={s.id}>
                    <div><strong>{s.a.name} vs {s.b.name}</strong><small className="muted"> · {s.format.toUpperCase()}</small></div>
                    <span className={`chip status-${status}`}>{status}</span>
                    {s.status==='created'&&<p>Volume {Number(s.volume).toFixed(2)} · Creator fee {Number(s.creatorFee).toFixed(2)} · Your share {s.share===null?'pending settlement':Number(formatUsdc(s.share)).toFixed(2)} · LP {s.withdrew?'early withdrawal recorded':'opening deposit held'}</p>}
                    {s.status === "created" ? <Link className="text-button" href={`/m/${encodeURIComponent(s.id)}`}>{m?.live?.priceYes != null ? `${(m.live.priceYes * 100).toFixed(1)} · ` : ""}View market →</Link> : <span />}
                  </div>
                );
              })}</div>;
            })()}
          </section>
        )}
        {tab === "matchups" && (theirs.length
          ? <div className="cards">{theirs.map((m) => <Contest key={m.specId} market={m} card />)}</div>
          : <div className="empty"><p>{loading ? "Loading matchups…" : own ? "You haven't published a matchup this gameweek." : "No matchups this gameweek yet."}</p>{own && <Link className="btn primary" href={`/c/${id}?tab=create`}>Create a matchup</Link>}</div>)}
      </div>
    </div>
  );
}
