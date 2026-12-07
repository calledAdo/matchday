"use client";
import { useState } from "react";
import { useEntry } from "../shell/providers";
import { Page } from "../shell/shell";

interface Found {
  id: number;
  name: string;
  manager: string;
}

export default function FplSettings() {
  const { save } = useEntry();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFound(null);
    const id = Number(value.trim());
    if (!/^\d{1,9}$/.test(value.trim()) || id <= 0) return setError("Enter the number from your FPL points page URL, digits only.");
    setBusy(true);
    try {
      const r = await fetch(`/api/fpl/entry/${id}`);
      const j = await r.json();
      if (!r.ok) throw new Error();
      setFound({ id, name: j.name, manager: `${j.player_first_name ?? ""} ${j.player_last_name ?? ""}`.trim() });
    } catch {
      setError("We couldn't find that team. Check the number and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>


      <form onSubmit={check} className="mt-8 rounded-2xl border border-line bg-surface p-4">
        <label htmlFor="fpl" className="display text-lg">Your FPL team ID</label>
        <input
          id="fpl" inputMode="numeric" autoComplete="off" placeholder="e.g. 799349" value={value}
          onChange={(e) => { setValue(e.target.value); setFound(null); setError(null); }}
          className="num mt-3 w-full rounded-xl border border-line bg-bg px-4 py-3 text-2xl outline-none focus:border-accent"
        />
        <p className="mt-2 text-xs text-muted">
          Find it in the web address of your FPL points page: fantasy.premierleague.com/entry/<span className="text-text">123456</span>/event/…
        </p>
        {error && <p role="alert" className="mt-3 text-sm text-no">{error}</p>}
        {found ? (
          <div className="mt-4 rounded-xl border border-yes/40 bg-yes/10 p-3">
            <div className="text-xs uppercase tracking-wide text-muted">Is this you?</div>
            <div className="display text-xl">{found.name}</div>
            <div className="text-sm text-muted">{found.manager}</div>
            <button type="button" onClick={() => { save(found.id, { name: found.name, manager: found.manager }); setFound(null); setValue(""); }} className="mt-3 w-full rounded-xl bg-accent py-3 font-bold text-bg active:scale-[0.99]">
              Yes, that&apos;s me
            </button>
          </div>
        ) : (
          <button type="submit" disabled={busy || !value} className="mt-4 w-full rounded-xl bg-accent py-3 font-bold text-bg disabled:opacity-40">
            {busy ? "Looking…" : "Find my team"}
          </button>
        )}
      </form>

    </Page>
  );
}
