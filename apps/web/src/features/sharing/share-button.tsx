'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { sharePaths } from './paths';
import './sharing.css';

export function ShareButton({ id, title }: { id: string; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState('');
  const paths = sharePaths(id);

  function open() {
    setUrl(new URL(paths.page, window.location.origin).href);
    setNotice('');
    dialog.current?.showModal();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Link copied.');
    } catch {
      setNotice(url);
    }
  }

  return <>
    <button type="button" className="market-share-icon" title="Share market" aria-label={`Share ${title}`} aria-haspopup="dialog" onClick={open}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15V3m-4 4 4-4 4 4M6 11H4v10h16V11h-2" />
      </svg>
    </button>
    <dialog ref={dialog} className="share-dialog panel" aria-label={`Share ${title}`} onClose={() => setUrl('')}>
      {url && <>
        <div className="row between"><h2>Share market</h2>
          <button className="btn" aria-label="Close share dialog" onClick={() => dialog.current?.close()}>×</button>
        </div>
        <Image unoptimized src={paths.image} alt={`Share card for ${title}`} width={1200} height={630}
          onError={() => setNotice('Card preview unavailable. You can still share the link.')} />
        <div className="row wrap">
          <a className="btn primary" target="_blank" rel="noopener noreferrer"
            href={`https://twitter.com/intent/tweet?${new URLSearchParams({ text: title, url })}`}>Post on X</a>
          <button className="btn" onClick={copy}>Copy link</button>
          <a className="btn" href={paths.image} download={`matchday-${id.replace(/[^a-z\d-]/gi, '-')}.png`}>Download card</a>
        </div>
        {notice && <p role="status">{notice}</p>}
      </>}
    </dialog>
  </>;
}
