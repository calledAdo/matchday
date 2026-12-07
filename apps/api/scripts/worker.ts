import { runWorker } from '../src/jobs/worker';
import { db,migrate } from '../src/db/pool';
const controller=new AbortController();
for(const event of ['SIGTERM','SIGINT']) process.once(event,()=>controller.abort());
await migrate();
try { await runWorker(controller.signal); } finally { await db.end(); }
