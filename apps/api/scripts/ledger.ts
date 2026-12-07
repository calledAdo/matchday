import { computeLedger } from '../src/services/ledger';
import { db } from '../src/db/pool';
try {console.table(await computeLedger(process.argv[2]));} finally {await db.end();}
