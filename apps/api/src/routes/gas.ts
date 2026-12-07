import type { FastifyInstance } from 'fastify';
import {z} from 'zod';
import {clientIp} from '../services/client-ip';
import {network} from '@matchday/chain/network';
import { dripGas } from '../services/gas';

export function gasRoute(app:FastifyInstance) {
  app.post('/gas',async(req,res)=>{
    const fail=(reason:string,status:number)=>res.code(status).send({ok:false,error:reason,reason});
    if(!network.gasDrip) return fail('Not found',404);
    const {wallet}=z.object({wallet:z.string()}).parse(JSON.parse(String(req.body)));
    const result = await dripGas(wallet,clientIp(req));
    return res.code(result.statusCode).send(result.body);
  });
}
