import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import test, { before, after } from 'node:test';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { criarApp } from '../src/app.js';

const testeUrl = process.env.TEST_DATABASE_URL;
const esquema = 'uc003_teste_' + randomBytes(8).toString('hex');
const segredo = randomBytes(32).toString('hex');
const senha = 'ParticypaTeste2026!';
const evento = (n) => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
const dados = { nome: 'Maria Souza', email: 'maria@example.test', telefone: '(44) 99999-0001' };
let administrador, pool, servidor, origem, maria, joao, idConfirmada, idPendente;

before(async () => {
  assert.ok(testeUrl, 'Configure TEST_DATABASE_URL com um banco exclusivo para testes.');
  administrador = new pg.Pool({ connectionString: testeUrl });
  await administrador.query('CREATE SCHEMA ' + esquema);
  pool = new pg.Pool({ connectionString: testeUrl, options: '-c search_path=' + esquema, max: 15 });
  const sql = (nome) => readFile(new URL('../sql/' + nome, import.meta.url), 'utf8');
  await pool.query(await sql('schema.sql'));
  const hash = await bcrypt.hash(senha, 5);
  await pool.query(await sql('seed.sql'), [hash]);
  await pool.query(await sql('seed-eventos.sql'));
  await pool.query(`
    INSERT INTO eventos (id, titulo, descricao, local, tipo, regiao, tema, data_evento, inscricoes_inicio, inscricoes_fim, capacidade, taxa)
    SELECT id, 'Concorrência', 'Teste', 'UEM', 'Teste', 'Norte', 'Teste',
      now()+interval '1 day', now()-interval '1 hour', now()+interval '1 hour', capacidade, taxa
    FROM (VALUES ($1::uuid, 5, 0), ($2::uuid, 5, 0), ($3::uuid, 1, 30)) AS amostra(id, capacidade, taxa)
  `, [evento(6), evento(7), evento(8)]);
  await pool.query(`
    INSERT INTO participantes (nome, email, senha_hash)
    SELECT 'Pessoa ' || numero, 'pessoa' || numero || '@example.test', $1
    FROM generate_series(1, 20) AS numero
  `, [hash]);

  servidor = criarApp({ pool, segredo }).listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  origem = 'http://127.0.0.1:' + servidor.address().port;
  maria = await autenticar('maria@example.test');
  joao = await autenticar('joao@example.test');
});

after(async () => {
  try {
    if (servidor?.listening) await new Promise((resolve, reject) => {
      servidor.close((erro) => erro ? reject(erro) : resolve());
    });
    await pool?.end();
    if (administrador) await administrador.query('DROP SCHEMA IF EXISTS ' + esquema + ' CASCADE');
  } finally {
    await administrador?.end();
  }
});

async function requisicao(caminho, { cookie, corpo } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (corpo !== undefined) headers['content-type'] = 'application/json';
  const resposta = await fetch(origem + '/api' + caminho, {
    method: corpo === undefined ? 'GET' : 'POST', headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const json = resposta.status === 204 ? null : await resposta.json();
  return { status: resposta.status, json, headers: resposta.headers };
}

async function autenticar(email) {
  const resposta = await requisicao('/auth/login', { corpo: { email, senha } });
  assert.equal(resposta.status, 200);
  const cookie = resposta.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.equal(resposta.json.senha_hash, undefined);
  return cookie.split(';')[0];
}

const solicitar = (numero, cookie, corpo = dados) =>
  requisicao('/eventos/' + evento(numero) + '/inscricoes', { cookie, corpo });

function verificarErro(resposta, status, codigo) {
  assert.equal(resposta.status, status);
  assert.equal(resposta.json.erro.codigo, codigo);
}

test('exige sessão válida e rejeita credenciais incorretas', async () => {
  verificarErro(await solicitar(1), 401, 'NAO_AUTENTICADO');
  verificarErro(await solicitar(1, maria + 'invalido'), 401, 'NAO_AUTENTICADO');
  verificarErro(await requisicao('/auth/login', { corpo: { email: dados.email, senha: 'incorreta' } }), 401, 'CREDENCIAIS_INVALIDAS');
  assert.equal((await requisicao('/auth/me', { cookie: maria })).json.email, dados.email);
  const logout = await requisicao('/auth/logout', { corpo: {}, cookie: maria });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/);
});

test('lista eventos e mostra taxa, vagas e dados exigidos no detalhe', async () => {
  const lista = await requisicao('/eventos', { cookie: maria });
  assert.equal(lista.status, 200);
  assert.equal(lista.json.find((item) => item.id === evento(3)).vagas_restantes, 0);
  const detalhe = await requisicao('/eventos/' + evento(2), { cookie: maria });
  assert.equal(detalhe.json.taxa, '30.00');
  assert.deepEqual(detalhe.json.dados_exigidos, ['nome', 'email']);
  verificarErro(await requisicao('/eventos/qualquer', { cookie: maria }), 404, 'EVENTO_NAO_ENCONTRADO');
});

test('inscrição gratuita confirma, persiste e permite consultar o código estável', async () => {
  const resposta = await solicitar(1, maria);
  assert.equal(resposta.status, 201);
  idConfirmada = resposta.json.id;
  assert.equal(resposta.json.status, 'CONFIRMADA');
  const caminho = '/inscricoes/' + idConfirmada + '/qrcode';
  const qr = await requisicao(caminho, { cookie: maria });
  assert.equal(qr.status, 200);
  assert.match(qr.json.codigo_qr, /^[a-f0-9]{32}$/);
  assert.deepEqual((await requisicao(caminho, { cookie: maria })).json, qr.json);
  const { rows: [registro] } = await pool.query(
    'SELECT nome_inscrito, codigo_qr FROM inscricoes WHERE id = $1', [idConfirmada],
  );
  assert.equal(registro.nome_inscrito, dados.nome);
  assert.equal(registro.codigo_qr, qr.json.codigo_qr);
});

test('evento pago registra pendência, reserva a vaga e impede consulta do QR', async () => {
  const resposta = await solicitar(8, maria);
  assert.equal(resposta.status, 201);
  idPendente = resposta.json.id;
  assert.equal(resposta.json.status, 'PENDENTE_PAGAMENTO');
  assert.equal(resposta.json.proximo_passo, 'PAGAMENTO');
  assert.equal(resposta.json.qrcode_disponivel, false);
  verificarErro(await requisicao('/inscricoes/' + idPendente + '/qrcode', { cookie: maria }), 409, 'QR_INDISPONIVEL');
  verificarErro(await solicitar(8, joao), 409, 'EVENTO_LOTADO');
});

test('isola a consulta de inscrições e QR Codes por participante', async () => {
  for (const caminho of ['/inscricoes/' + idConfirmada, '/inscricoes/' + idConfirmada + '/qrcode']) {
    verificarErro(await requisicao(caminho, { cookie: joao }), 404, 'INSCRICAO_NAO_ENCONTRADA');
  }
  const lista = await requisicao('/inscricoes/me', { cookie: maria });
  assert.deepEqual(new Set(lista.json.map((item) => item.id)), new Set([idConfirmada, idPendente]));
  assert.deepEqual((await requisicao('/inscricoes/me', { cookie: joao })).json, []);
});

test('rejeita dados inválidos e relata os campos', async () => {
  const resposta = await solicitar(5, maria, { nome: ' ', email: 'inválido', telefone: '--------' });
  verificarErro(resposta, 422, 'DADOS_INVALIDOS');
  assert.deepEqual(Object.keys(resposta.json.erro.campos).sort(), ['email', 'nome', 'telefone']);
});

test('bloqueia inscrição duplicada', async () => {
  verificarErro(await solicitar(1, maria), 409, 'INSCRICAO_DUPLICADA');
});

test('bloqueia evento inexistente, lotado, cancelado e fora do período', async () => {
  verificarErro(await solicitar(9, maria), 404, 'EVENTO_NAO_ENCONTRADO');
  verificarErro(await solicitar(3, maria), 409, 'EVENTO_LOTADO');
  verificarErro(await solicitar(4, maria), 409, 'EVENTO_CANCELADO');
  verificarErro(await solicitar(5, maria), 409, 'FORA_DO_PERIODO');
});

test('concorrência de 20 participantes preserva exatamente 5 vagas', async () => {
  const cookies = await Promise.all(Array.from({ length: 20 }, (_, i) => autenticar('pessoa' + (i + 1) + '@example.test')));
  const respostas = await Promise.all(cookies.map((cookie) => solicitar(6, cookie)));
  assert.equal(respostas.filter((r) => r.status === 201).length, 5);
  assert.equal(respostas.filter((r) => r.json.erro?.codigo === 'EVENTO_LOTADO').length, 15);
  const { rows: [resultado] } = await pool.query(
    'SELECT count(*)::int AS n FROM inscricoes WHERE evento_id = $1', [evento(6)],
  );
  assert.equal(resultado.n, 5);
});

test('10 solicitações simultâneas do mesmo participante geram uma inscrição', async () => {
  const respostas = await Promise.all(Array.from({ length: 10 }, () => solicitar(7, maria)));
  assert.equal(respostas.filter((r) => r.status === 201).length, 1);
  assert.equal(respostas.filter((r) => r.json.erro?.codigo === 'INSCRICAO_DUPLICADA').length, 9);
  const { rows: [resultado] } = await pool.query(
    'SELECT count(*)::int AS n FROM inscricoes WHERE evento_id = $1', [evento(7)],
  );
  assert.equal(resultado.n, 1);
});
