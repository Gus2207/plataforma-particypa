import express from 'express';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { join } from 'node:path';
import {
  ErroApi, erroEvento, erroInscricao, listarEventos, obterEvento,
  inscrever, buscarInscricoes, buscarQr,
} from './inscricoes.js';

const login = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  senha: z.string().min(1).refine((senha) => Buffer.byteLength(senha) <= 72, 'Senha inválida.'),
});
const inscricao = z.object({
  nome: z.string({ error: 'Informe o nome.' }).trim().min(2, 'Informe o nome completo.').max(120, 'Use até 120 caracteres.'),
  email: z.string({ error: 'Informe o e-mail.' }).trim().toLowerCase().max(254, 'E-mail muito longo.').pipe(z.email('Informe um e-mail válido.')),
  telefone: z.string().trim().refine(
    (valor) => !valor || (/^[+() .\d-]{8,25}$/.test(valor) && valor.replace(/\D/g, '').length >= 8),
    'Informe um telefone válido.',
  ).optional(),
});

function validar(esquema, dados) {
  const resultado = esquema.safeParse(dados);
  if (resultado.success) return resultado.data;
  const campos = Object.fromEntries(
    resultado.error.issues.filter((item) => item.path.length).map((item) => [item.path[0], item.message]),
  );
  throw new ErroApi(422, 'DADOS_INVALIDOS', 'Confira os dados informados.', campos);
}

function validarId(valor, erro) {
  if (!z.uuid().safeParse(valor).success) throw erro();
  return valor;
}

const erroSessao = () => new ErroApi(401, 'NAO_AUTENTICADO', 'Entre com sua conta para continuar.');

export function criarApp({ pool, segredo, pastaFrontend, producao = false, demo = false }) {
  if (!segredo || Buffer.byteLength(segredo) < 32 || segredo.startsWith('troque-por-uma-chave')) {
    throw new Error('Configure JWT_SECRET com no mínimo 32 bytes aleatórios.');
  }
  const app = express();
  const api = express.Router();
  const cookie = 'particypa_sessao';
  const duracao = 2 * 60 * 60;
  const opcoesCookie = { httpOnly: true, secure: producao, sameSite: 'strict', path: '/api' };
  const jwtOpcoes = { algorithms: ['HS256'], issuer: 'particypa', audience: 'particypa-web' };
  const hashFicticio = bcrypt.hashSync('credencial-inexistente', 12);

  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: producao ? [] : null } }, strictTransportSecurity: producao }));
  app.use('/api', api);
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '16kb' }));

  api.get('/config', (req, res) => res.json({ demo }));
  api.post('/auth/login', async (req, res) => {
    const { email, senha } = validar(login, req.body);
    const { rows: [pessoa] } = await pool.query(
      'SELECT id, nome, email, telefone, senha_hash FROM participantes WHERE email = $1', [email],
    );
    if (!await bcrypt.compare(senha, pessoa?.senha_hash || hashFicticio) || !pessoa) {
      throw new ErroApi(401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha inválidos.');
    }
    const { senha_hash, ...participante } = pessoa;
    const token = jwt.sign({}, segredo, {
      algorithm: 'HS256', issuer: jwtOpcoes.issuer, audience: jwtOpcoes.audience,
      subject: participante.id, expiresIn: duracao,
    });
    res.cookie(cookie, token, { ...opcoesCookie, maxAge: duracao * 1000 }).json(participante);
  });
  api.post('/auth/logout', (req, res) => res.clearCookie(cookie, opcoesCookie).status(204).end());

  api.use((req, res, next) => {
    const token = req.headers.cookie?.match(/(?:^|;\s*)particypa_sessao=([\w.-]+)(?:;|$)/)?.[1];
    if (!token) throw erroSessao();
    let payload;
    try {
      payload = jwt.verify(token, segredo, jwtOpcoes);
    } catch {
      throw erroSessao();
    }
    if (!z.uuid().safeParse(payload.sub).success) throw erroSessao();
    req.participanteId = payload.sub;
    next();
  });

  api.get('/auth/me', async (req, res) => {
    const { rows: [pessoa] } = await pool.query(
      'SELECT id, nome, email, telefone FROM participantes WHERE id = $1', [req.participanteId],
    );
    if (!pessoa) throw erroSessao();
    res.json(pessoa);
  });

  api.get('/eventos', async (req, res) => res.json(await listarEventos(pool)));
  api.get('/eventos/:id', async (req, res) => {
    res.json(await obterEvento(pool, validarId(req.params.id, erroEvento)));
  });
  api.post('/eventos/:id/inscricoes', async (req, res) => {
    const id = validarId(req.params.id, erroEvento);
    const dados = validar(inscricao, req.body);
    const resultado = await inscrever(pool, id, req.participanteId, dados);
    res.location('/api/inscricoes/' + resultado.id).status(201).json(resultado);
  });
  api.get('/inscricoes/me', async (req, res) => res.json(await buscarInscricoes(pool, req.participanteId)));
  api.get('/inscricoes/:id', async (req, res) => {
    res.json(await buscarInscricoes(pool, req.participanteId, validarId(req.params.id, erroInscricao)));
  });
  api.get('/inscricoes/:id/qrcode', async (req, res) => {
    res.json(await buscarQr(pool, req.participanteId, validarId(req.params.id, erroInscricao)));
  });
  api.use((req, res) => res.status(404).json({ erro: { codigo: 'ROTA_NAO_ENCONTRADA', mensagem: 'Rota não encontrada.', campos: {} } }));

  if (pastaFrontend) {
    app.use(express.static(pastaFrontend));
    app.get(/.*/, (req, res, next) => {
      if (!req.accepts('html') || req.path.startsWith('/assets/')) return next();
      res.sendFile(join(pastaFrontend, 'index.html'));
    });
  }

  app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    if (erro instanceof ErroApi) {
      return res.status(erro.status).json({ erro: { codigo: erro.codigo, mensagem: erro.message, campos: erro.campos } });
    }
    if (erro.type === 'entity.parse.failed' || erro.type === 'entity.too.large') {
      return res.status(erro.status).json({ erro: {
        codigo: erro.status === 413 ? 'CORPO_MUITO_GRANDE' : 'JSON_INVALIDO',
        mensagem: erro.status === 413 ? 'Corpo da requisição muito grande.' : 'Envie um JSON válido.', campos: {},
      } });
    }
    console.error('Falha ao atender a requisição:', erro.code || erro.name);
    res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', mensagem: 'Não foi possível concluir a solicitação.', campos: {} } });
  });
  return app;
}
