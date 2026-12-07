async function proxy(request:Request) {
  const url=new URL(request.url);
  const headers=new Headers();
  for(const name of ['content-type','x-wallet','x-timestamp','x-signature']) {
    const value=request.headers.get(name);
    if(value) headers.set(name,value);
  }
  // The backend sees every request from this server's IP; pass the real client IP (for per-IP limits) with a shared secret.
  const clientIp=request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip');
  if(clientIp && process.env.PROXY_SECRET) { headers.set('x-matchday-client-ip',clientIp); headers.set('x-matchday-proxy-secret',process.env.PROXY_SECRET); }
  try {
    const response=await fetch(`${process.env.API_URL ?? 'http://127.0.0.1:4000'}${url.pathname.slice(4)}${url.search}`,{
      method:request.method,body:request.method==='GET'?undefined:await request.text(),headers,cache:'no-store',signal:AbortSignal.timeout(30000)});
    return new Response(response.body,{status:response.status,headers:{'content-type':'application/json'}});
  } catch { return Response.json({error:'Matchday server unreachable'},{status:503}); }
}

export { proxy as GET, proxy as POST, proxy as DELETE };
