import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { criarPool } from '../src/db.js';

const argumentos = process.argv.slice(2);
if (argumentos.some((arg) => arg !== '--demo')) throw new Error('Uso: npm run db:init -- [--demo]');
const demo = argumentos.includes('--demo');
const pool = criarPool();
try {
  const banco = await pool.connect();
  try {
    await banco.query('BEGIN');
    await banco.query(await readFile(new URL('../sql/schema.sql', import.meta.url), 'utf8'));
    if (demo) {
      const hash = await bcrypt.hash(process.env.DEMO_PASSWORD || 'ParticypaDemo2026!', 12);
      await banco.query(await readFile(new URL('../sql/seed.sql', import.meta.url), 'utf8'), [hash]);
      await banco.query(await readFile(new URL('../sql/seed-eventos.sql', import.meta.url), 'utf8'));
    }
    await banco.query('COMMIT');
    console.log(demo ? 'Banco inicializado com dados fictícios.' : 'Estrutura do banco inicializada.');
  } catch (erro) {
    await banco.query('ROLLBACK');
    throw erro;
  } finally {
    banco.release();
  }
} finally {
  await pool.end();
}
