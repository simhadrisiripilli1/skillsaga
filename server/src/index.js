import { env } from './config/env.js';
import { app } from './app.js';

app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`SkillSaga server listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
});
