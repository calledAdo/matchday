import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { clientIp } from '../services/client-ip';
import { network } from '@matchday/chain/network';
import { dripPlayMoney } from '../services/play-money';

export function playMoneyRoute(app: FastifyInstance) {
  app.post('/play-money', async (req, res) => {
    const fail = (reason: string, status: number) => res.code(status).send({ ok: false, error: reason, reason });
    if (!network.faucet) return fail('Not found', 404);
    const parsed = z.object({ wallet: z.string().max(64) }).safeParse(typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body);
    if (!parsed.success) return fail('Invalid wallet', 400);
    const result = await dripPlayMoney(parsed.data.wallet, clientIp(req));
    return res.code(result.statusCode).send(result.body);
  });
}
