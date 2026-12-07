import { db, migrate } from '../src/db/pool';
try { await migrate(); } finally { await db.end(); }
