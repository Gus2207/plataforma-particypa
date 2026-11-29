import { fileURLToPath } from 'node:url';
import { access } from 'node:fs/promises';
import { criarApp } from './app.js';
import { criarPool } from './db.js';

const pastaFrontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
try {
  await access(fileURLToPath(new URL('../../frontend/dist/index.html', import.meta.url)));
} catch {
  throw new Error('Execute npm run build antes de iniciar a aplicação.');
}
const pool = criarPool();
const app = criarApp({
  pool, segredo: process.env.JWT_SECRET, pastaFrontend,
  producao: process.env.NODE_ENV === 'production', demo: process.env.SHOW_DEMO_HINT === 'true',
});
await pool.query('SELECT 1 FROM eventos LIMIT 1');
const porta = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const servidor = app.listen(porta, host, () => console.log('Particypa disponível em http://' + host + ':' + servidor.address().port));
for (const sinal of ['SIGTERM', 'SIGINT']) {
  process.once(sinal, () => servidor.close(() => pool.end()));
}
