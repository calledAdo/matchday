"use client";
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {SWATCHES} from '@matchday/core/curators/types';
import {useWallet} from '../../../features/shell/providers';
import {useCentre} from '../../../features/shell/context';
import {signedHeaders} from '../../../features/curators/sign';
import {OwnerRedirect} from '../../../features/curators/owner-redirect';
export default function NewProfile(){
 const wallet=useWallet();const router=useRouter();const {canCurate,refreshProfiles,profilesReady,ownerProfile}=useCentre();
 const [name,setName]=useState('');const [bio,setBio]=useState('');const [avatar,setAvatar]=useState<string>(SWATCHES[0].hex);
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 if(ownerProfile)return <OwnerRedirect tab="create"/>;
 if(!profilesReady)return <p>Checking curator access…</p>;
 if(!canCurate)return <h1>Curating is invite-only right now</h1>;
 return <><h1>Become a curator</h1><p className="panel curator-notice"><strong>Opening costs and earnings</strong>Opening a matchup takes at least 25.00 mUSDC in liquidity plus about 0.03 SOL. Keep your opening liquidity in until close to earn 50% of the creator fees.</p><form className="panel p-5 builder-form" onSubmit={async event=>{event.preventDefault();setBusy(true);setError('');try{
 const body=JSON.stringify({name,bio,avatar});const response=await fetch('/api/curators',{method:'POST',body,headers:await signedHeaders(wallet,'profile',body)});const result=await response.json();if(!response.ok)throw new Error(result.error);await refreshProfiles();router.replace(`/c/${result.id}?tab=create`);
 }catch(reason){setError(reason instanceof Error?reason.message:'Could not create profile');}finally{setBusy(false);}}}>
 <label>Name<input required maxLength={24} value={name} onChange={event=>setName(event.target.value)}/></label><fieldset><legend>Colour</legend><div className="row wrap">{SWATCHES.map(swatch=><button type="button" aria-pressed={avatar===swatch.hex} aria-label={swatch.name} style={{background:swatch.hex,color:swatch.ink}} className="btn" key={swatch.hex} onClick={()=>setAvatar(swatch.hex)}>{avatar===swatch.hex?'✓':'○'}</button>)}</div></fieldset><label>Bio<textarea maxLength={120} value={bio} onChange={event=>setBio(event.target.value)}/></label>
 <article className="curator-card panel p-4"><span className="avatar" style={{background:avatar}}>{name.trim().split(/\s+/).map(word=>word[0]).slice(0,2).join('').toUpperCase()}</span><h2>{name||'Your profile'}</h2><p>{bio}</p></article><button className="btn primary" disabled={busy}>Create profile</button>{error&&<p role="alert">{error}</p>}</form></>;
}
