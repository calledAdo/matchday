import type { FastifyInstance, FastifyRequest } from 'fastify';
import {z} from 'zod';
import { listMatchups, prepareMatchup, sendMatchup } from '../services/matchups';

export function matchupRoutes(app:FastifyInstance,ownerOf:(req:FastifyRequest,action:string)=>string|null) {
  app.get('/matchups',async req=>{
    const {gw,curator}=z.object({gw:z.coerce.number().int().min(1).max(38).optional(),curator:z.string().optional()}).parse(req.query);
    return listMatchups(gw,curator);
  });
  for(const publish of [true,false]) app.post(publish?'/matchups':'/matchups/quote',async(req,res)=>{
    const payload=z.record(z.string(),z.unknown()).parse(JSON.parse(String(req.body)));
    const owner=publish?ownerOf(req,'matchup'):null;
    const result = await prepareMatchup(publish,payload,owner);
    return res.code(result.statusCode).send(result.body);
  });
  app.post('/matchups/:id/send',async(req,res)=>{
    const {id}=z.object({id:z.string().uuid()}).parse(req.params);
    const {transaction}=z.object({transaction:z.string().max(1644)}).parse(JSON.parse(String(req.body)));
    const result = await sendMatchup(id,transaction);
    return res.code(result.statusCode).send(result.body);
  });
}
