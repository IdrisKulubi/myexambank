import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";

type DB = ReturnType<typeof drizzle<typeof schema>>;

let _db: DB | null = null;

function getDb(): DB {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not defined");
    }
    _db = drizzle(neon(url), { schema });
  }
  return _db;
}

/** Lazily-initialised Drizzle client (Neon HTTP). Safe to import at build time. */
export const db = new Proxy({} as DB, {
  get(_, prop) {
    return Reflect.get(getDb(), prop);
  },
});
