import { closeDb, getDb } from "../src/db/client";
import { seedDemo } from "../src/db/seed";

// Run through `npm run db:seed`. DATABASE_URL comes from .env.local.
// It resets the demo: all Reservations are replaced by new ones around today.
await seedDemo(getDb());
await closeDb();
console.log("Seed done.");
