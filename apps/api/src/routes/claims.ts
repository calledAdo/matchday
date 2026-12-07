import type { FastifyInstance, FastifyRequest } from 'fastify';
import {z} from 'zod';
const addressSchema=z.object({address:z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)});
import { walletEarnings, claimEarnings } from '../services/claims';

export function claimRoutes(app:FastifyInstance,ownerOf:(req:FastifyRequest,action:string)=>string|null){
  app.get('/wallets/:address/earnings',async req=>{
    const {address}=addressSchema.parse(req.params);
    return walletEarnings(address);
  });
  app.post('/wallets/:address/claim',async(req,res)=>{
    const {address}=addressSchema.parse(req.params);
    if(ownerOf(req,'claim')!==address) return res.code(403).send({error:'Wallet signature required'});
    const {id}=z.object({id:z.string().uuid()}).parse(JSON.parse(String(req.body)));
    const result = await claimEarnings(address,id);
    return res.code(result.statusCode).send(result.body);
  });
}
