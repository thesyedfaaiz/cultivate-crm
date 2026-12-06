/**
 * Drops every collection in one database. Does not create a company.
 *
 * From server/:
 *   npm run db:wipe
 *   npm run db:wipe -- .env.prod --confirm-prod
 */
import mongoose from 'mongoose';
import {
  assertDatabase,
  connectDatabase,
  databaseName,
  loadSeedEnv,
  safeMessage,
} from './seedDb.js';

const envFile = loadSeedEnv();

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error(`MONGODB_URI missing in ${envFile}`);
  const dbName = databaseName(uri);
  assertDatabase(dbName, envFile, 'wipe');

  console.log(`Wipe from ${envFile}`);
  console.log(`Connecting to database: ${dbName}`);
  await connectDatabase(uri);
  await mongoose.connection.dropDatabase();
  console.log(`Wiped database: ${dbName}`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(safeMessage(error));
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
