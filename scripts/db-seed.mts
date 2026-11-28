import { closeDb, getDb } from "../src/db/client";
import { seedMenu } from "../src/db/seed";

// Run through `npm run db:seed`. DATABASE_URL comes from .env.local.
await seedMenu(getDb());
await closeDb();
console.log("Seed done.");
