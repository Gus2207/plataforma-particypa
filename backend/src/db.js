import pg from 'pg';

export function criarPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('Configure DATABASE_URL com a conexão do PostgreSQL.');
  return new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
}
