import 'dotenv/config';
import { connectDB } from './config/db';
import app from './app';
import { initializeTeamModules } from './teamModules';

const PORT = process.env['PORT'] ?? '5000';
async function main() {
  await connectDB();
  await initializeTeamModules();
  app.listen(Number(PORT), () => {
    console.log(`🚀 Server listening on http://localhost:${PORT}`);
    console.log(`🏥 Health: http://localhost:${PORT}/api/v1/health`);
  });
}

main();
