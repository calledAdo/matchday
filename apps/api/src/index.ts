import Fastify from 'fastify';
import cors from '@fastify/cors';
import {config} from './config';
import {db,migrate} from './db/pool';
import {runWorker} from './jobs/worker';
import {registerRoutes} from './routes/app';

const app=Fastify();
await app.register(cors,{origin:(config.WEB_ORIGIN).split(',')});
await migrate();
registerRoutes(app);
await app.listen({port:config.PORT,host:config.HOST});
const controller=new AbortController();
if(!process.argv.includes('--no-worker')) void runWorker(controller.signal).catch(error=>{console.error('Worker stopped',error.message);process.exitCode=1;});
for(const event of ['SIGTERM','SIGINT']) process.once(event,async()=>{controller.abort();await app.close();await db.end();process.exit(0);});
