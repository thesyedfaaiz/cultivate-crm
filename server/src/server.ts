import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './infrastructure/database/mongoose.js';

async function bootstrap() {
  await connectDatabase();
  const app = createApp();

  app.listen(env.PORT, () => {
    console.log(`Cultivate CRM API listening on http://localhost:${env.PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
