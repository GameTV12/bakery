import { closeDb, getDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";

// Run through `npm run db:migrate`. DATABASE_URL comes from .env.local here, from the project env on Vercel.
await runMigrations(getDb());
await closeDb();
console.log("Migrations applied.");
