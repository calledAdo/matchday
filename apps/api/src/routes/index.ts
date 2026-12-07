import { weekFixtures } from '../services/fixtures';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { GET as fplbootstrapGet } from "./fpl/bootstrap/route";
import { GET as fplentryidpicksgwGet } from "./fpl/entry/[id]/picks/[gw]/route";
import { GET as fplentryidGet } from "./fpl/entry/[id]/route";
import { GET as fpllivegwGet } from "./fpl/live/[gw]/route";
import { GET as gwgwstateGet } from "./gw/[gw]/state/route";
import { GET as playersGet } from "./players/route";
import { GET as snapshotsgwfileGet } from "./snapshots/[gw]/[file]/route";

async function send(reply: FastifyReply, response: Response) {
  response.headers.forEach((value, name) => reply.header(name, value));
  return reply.code(response.status).send(await response.text());
}

export function registerDataRoutes(app: FastifyInstance) {
  app.get<{Params:{gw:string}}>('/fpl/fixtures/:gw', req => weekFixtures(Number(req.params.gw)));
  app.get('/fpl/bootstrap', async (_req, reply) => send(reply, await fplbootstrapGet()));
  app.get<{Params:{id:string;gw:string}}>('/fpl/entry/:id/picks/:gw', async (req, reply) => send(reply, await fplentryidpicksgwGet(new Request(new URL(req.url, 'http://localhost')), { params: Promise.resolve(req.params) })));
  app.get<{Params:{id:string}}>('/fpl/entry/:id', async (req, reply) => send(reply, await fplentryidGet(new Request(new URL(req.url, 'http://localhost')), { params: Promise.resolve(req.params) })));
  app.get<{Params:{gw:string}}>('/fpl/live/:gw', async (req, reply) => send(reply, await fpllivegwGet(new Request(new URL(req.url, 'http://localhost')), { params: Promise.resolve(req.params) })));
  app.get<{Params:{gw:string}}>('/gw/:gw/state', async (req, reply) => send(reply, await gwgwstateGet(new Request(new URL(req.url, 'http://localhost')), { params: Promise.resolve(req.params) })));
  app.get('/players', async (req, reply) => send(reply, await playersGet(new Request(new URL(req.url, 'http://localhost')))));
  app.get<{Params:{gw:string;file:string}}>('/snapshots/:gw/:file', async (req, reply) => send(reply, await snapshotsgwfileGet(new Request(new URL(req.url, 'http://localhost')), { params: Promise.resolve(req.params) })));
}
