import { randomBytes } from 'node:crypto';

export class ErroApi extends Error {
  constructor(status, codigo, mensagem, campos = {}) {
    super(mensagem);
    Object.assign(this, { status, codigo, campos });
  }
}

export const erroEvento = () => new ErroApi(404, 'EVENTO_NAO_ENCONTRADO', 'Evento não encontrado.');
export const erroInscricao = () => new ErroApi(404, 'INSCRICAO_NAO_ENCONTRADA', 'Inscrição não encontrada.');
const erroDuplicada = () => new ErroApi(409, 'INSCRICAO_DUPLICADA', 'Você já possui uma inscrição ativa neste evento.');
const ativas = "status IN ('CONFIRMADA', 'PENDENTE_PAGAMENTO')";

export async function listarEventos(banco) {
  const { rows } = await banco.query(`
    SELECT e.*, e.capacidade - count(i.id)::int AS vagas_restantes,
        (NOT e.cancelado AND now() BETWEEN e.inscricoes_inicio AND e.inscricoes_fim) AS inscricoes_abertas
    FROM eventos e
    LEFT JOIN inscricoes i ON i.evento_id = e.id AND i.${ativas}
    GROUP BY e.id ORDER BY e.data_evento, e.id
  `);
  return rows;
}

export async function obterEvento(banco, id) {
  const { rows: [evento] } = await banco.query(`
    SELECT e.*, e.capacidade - count(i.id)::int AS vagas_restantes,
        (NOT e.cancelado AND now() BETWEEN e.inscricoes_inicio AND e.inscricoes_fim) AS inscricoes_abertas
    FROM eventos e
    LEFT JOIN inscricoes i ON i.evento_id = e.id AND i.${ativas}
    WHERE e.id = $1 GROUP BY e.id
  `, [id]);
  if (!evento) throw erroEvento();
  return { ...evento, dados_exigidos: ['nome', 'email'] };
}

export async function inscrever(pool, eventoId, participanteId, dados) {
  const banco = await pool.connect();
  let descartarConexao = false;
  try {
    await banco.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    // A linha do evento serializa inscrições que disputam as mesmas vagas.
    const { rows: [evento] } = await banco.query('SELECT * FROM eventos WHERE id = $1 FOR UPDATE', [eventoId]);
    if (!evento) throw erroEvento();
    if (evento.cancelado) throw new ErroApi(409, 'EVENTO_CANCELADO', 'Este evento foi cancelado.');

    const { rows: [validacao] } = await banco.query(`
      SELECT statement_timestamp() BETWEEN $3::timestamptz AND $4::timestamptz AS no_periodo,
        count(*)::int AS ocupadas,
        coalesce(bool_or(participante_id = $2), false) AS duplicada
      FROM inscricoes WHERE evento_id = $1 AND ${ativas}
    `, [eventoId, participanteId, evento.inscricoes_inicio, evento.inscricoes_fim]);
    if (!validacao.no_periodo) {
      throw new ErroApi(409, 'FORA_DO_PERIODO', 'Este evento está fora do período de inscrições.');
    }
    if (validacao.duplicada) throw erroDuplicada();
    if (validacao.ocupadas >= evento.capacidade) {
      throw new ErroApi(409, 'EVENTO_LOTADO', 'As vagas deste evento já foram preenchidas.');
    }

    const gratuito = Number(evento.taxa) === 0;
    const status = gratuito ? 'CONFIRMADA' : 'PENDENTE_PAGAMENTO';
    const codigoQr = gratuito ? randomBytes(16).toString('hex') : null;
    const { rows: [inscricao] } = await banco.query(`
      INSERT INTO inscricoes
        (evento_id, participante_id, status, valor_taxa, nome_inscrito, email_inscrito, telefone_inscrito, codigo_qr)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, evento_id, status, valor_taxa, criada_em
    `, [eventoId, participanteId, status, evento.taxa, dados.nome, dados.email, dados.telefone || null, codigoQr]);
    await banco.query('COMMIT');
    return { ...inscricao, qrcode_disponivel: gratuito, proximo_passo: gratuito ? null : 'PAGAMENTO' };
  } catch (erro) {
    try {
      await banco.query('ROLLBACK');
    } catch {
      descartarConexao = true;
    }
    if (erro.code === '23505' && erro.constraint === 'uq_inscricao_ativa') throw erroDuplicada();
    throw erro;
  } finally {
    banco.release(descartarConexao);
  }
}

export async function buscarInscricoes(banco, participanteId, inscricaoId = null) {
  const { rows } = await banco.query(`
    SELECT i.id, i.evento_id, i.status, i.valor_taxa, i.criada_em, e.titulo AS evento,
      i.status = 'CONFIRMADA' AS qrcode_disponivel
    FROM inscricoes i JOIN eventos e ON e.id = i.evento_id
    WHERE i.participante_id = $1 AND ($2::uuid IS NULL OR i.id = $2)
    ORDER BY i.criada_em DESC, i.id
  `, [participanteId, inscricaoId]);
  if (!inscricaoId) return rows;
  if (!rows.length) throw erroInscricao();
  return rows[0];
}

export async function buscarQr(banco, participanteId, inscricaoId) {
  const { rows: [inscricao] } = await banco.query(
    'SELECT status, codigo_qr FROM inscricoes WHERE participante_id = $1 AND id = $2',
    [participanteId, inscricaoId],
  );
  if (!inscricao) throw erroInscricao();
  if (inscricao.status !== 'CONFIRMADA') {
    throw new ErroApi(409, 'QR_INDISPONIVEL', 'O QR Code fica disponível após a confirmação da inscrição.');
  }
  return { codigo_qr: inscricao.codigo_qr };
}
