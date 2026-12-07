import * as catalog from '../services/catalog';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { registerDataRoutes } from './index';
import { z } from 'zod';
import { buildMarketsPayload } from '../services/app/server-data';
import { canCurate,signer } from '../services/curators/profiles';
import { SWATCHES } from '@matchday/core/curators/types';
import { matchupRoutes } from './matchups';
import { gasRoute } from './gas';
import { playMoneyRoute } from './play-money';
import { claimRoutes } from './claims';

export function registerRoutes(app: FastifyInstance) {
  app.setErrorHandler((error,req,res)=>{
    const code=error instanceof z.ZodError || error instanceof SyntaxError ? 400 : Number((error as {statusCode?:number}).statusCode) || 500;
    res.code(code).send({error:code===500?'Matchday server unavailable':'Invalid request'});
  });
  app.get('/health',async()=>{await catalog.health();return {ok:true};});
  app.get('/registry/weeks',async()=>({weeks:(await catalog.weeks()).rows.map(row=>row.gw)}));
  const spec=z.object({specId:z.string().min(1).max(256)});
  const address=z.object({address:z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)});
  const week=z.coerce.number().int().min(1).max(38);
  app.get('/markets',async req=>{
    const {gw}=z.object({gw:z.union([z.literal('all'),week]).default('all')}).parse(req.query);
    const {rows}=await catalog.registries(gw);
    return buildMarketsPayload(gw,rows.map(row=>row.registry));
  });
  app.get('/markets/:specId',async(req,res)=>{
    const {rows}=await catalog.registry(spec.parse(req.params).specId);
    return rows[0]?.registry ?? res.code(404).send({error:'Unknown market'});
  });
  app.get('/markets/:specId/history',async req=>{
    const {rows}=await catalog.history(spec.parse(req.params).specId);
    return {points:rows.map(row=>[row.ts.getTime(),row.price])};
  });
  app.get('/markets/:specId/trades',async req=>{
    const {limit}=z.object({limit:z.coerce.number().int().min(1).max(500).default(50)}).parse(req.query);
    return {trades:(await catalog.marketTrades(spec.parse(req.params).specId,limit)).rows};
  });
  app.get('/wallets/:address/trades',async req=>({trades:(await catalog.walletTrades(address.parse(req.params).address)).rows}));
  app.get('/wallets/:address/liquidity',async req=>({markets:(await catalog.liquidity(address.parse(req.params).address)).rows}));
  app.get('/wallets/:address/following',async req=>({following:(await catalog.following(address.parse(req.params).address)).rows.map(row=>row.curator_id)}));
  app.get('/curators',async req=>({curators:(await catalog.curators()).rows,canCurate:canCurate(z.object({owner:z.string().optional()}).parse(req.query).owner ?? '')}));
  app.get('/curators/:id',async(req,res)=>(await catalog.curator(z.object({id:z.string()}).parse(req.params).id)).rows[0] ?? res.code(404).send({error:'Unknown curator'}));
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json',{parseAs:'string'},(_req,body,done)=>done(null,body));
  function ownerOf(req:FastifyRequest,action:string) {
    const headers=new Headers();
    for(const name of ['x-wallet','x-timestamp','x-signature']) if(typeof req.headers[name]==='string') headers.set(name,req.headers[name]);
    return signer(new Request('http://localhost',{headers}),action,String(req.body));
  }
  app.post('/curators',async(req,res)=>{
    const owner=ownerOf(req,'profile');
    if(!owner || !canCurate(owner)) return res.code(403).send({error:'Profile signature or invite required'});
    const {name,avatar,bio}=z.object({name:z.string().trim().min(1).max(24),avatar:z.enum(SWATCHES.map(item=>item.hex)),bio:z.string().max(120)}).parse(JSON.parse(String(req.body)));
    const result=await catalog.createCurator(owner,name,avatar,bio);
    return result.rowCount ? res.code(201).send(result.rows[0]) : res.code(409).send({error:'Profile already exists'});
  });
  app.route({method:['POST','DELETE'],url:'/follows',handler:async(req,res)=>{
    const owner=ownerOf(req,req.method==='POST'?'follow':'unfollow');
    if(!owner) return res.code(401).send({error:'Invalid signature'});
    const {curatorId}=z.object({curatorId:z.string().max(100)}).parse(JSON.parse(String(req.body)));
    await catalog.setFollowing(owner,curatorId,req.method==='POST');
    return {ok:true};
  }});
  registerDataRoutes(app);
  matchupRoutes(app,ownerOf);
  claimRoutes(app,ownerOf);
  gasRoute(app);
  playMoneyRoute(app);
}
