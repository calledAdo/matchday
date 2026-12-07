"use client";
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useCentre} from '../shell/context';
export function OwnerRedirect({tab}:{tab:string}) {
 const {profilesReady,ownerProfile}=useCentre();const router=useRouter();
 useEffect(()=>{if(profilesReady)router.replace(ownerProfile?`/c/${ownerProfile.id}?tab=${tab}`:'/curators/new');},[profilesReady,ownerProfile,router,tab]);
 return <p>Checking your curator profile…</p>;
}
