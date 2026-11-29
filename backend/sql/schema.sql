CREATE TABLE IF NOT EXISTS participantes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nome text NOT NULL,
    email text NOT NULL UNIQUE CHECK (email = lower(email)),
    telefone text,
    senha_hash text NOT NULL
);

CREATE TABLE IF NOT EXISTS eventos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    titulo text NOT NULL,
    descricao text NOT NULL,
    local text NOT NULL,
    tipo text NOT NULL,
    regiao text NOT NULL,
    tema text NOT NULL,
    data_evento timestamptz NOT NULL,
    inscricoes_inicio timestamptz NOT NULL,
    inscricoes_fim timestamptz NOT NULL,
    capacidade integer NOT NULL CHECK (capacidade > 0),
    taxa numeric(10, 2) NOT NULL DEFAULT 0 CHECK (taxa >= 0),
    cancelado boolean NOT NULL DEFAULT false,
    CHECK (inscricoes_inicio <= inscricoes_fim)
);

CREATE TABLE IF NOT EXISTS inscricoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    evento_id uuid NOT NULL REFERENCES eventos(id),
    participante_id uuid NOT NULL REFERENCES participantes(id),
    status text NOT NULL CHECK (status IN ('CONFIRMADA', 'PENDENTE_PAGAMENTO', 'CANCELADA')),
    valor_taxa numeric(10, 2) NOT NULL CHECK (valor_taxa >= 0),
    nome_inscrito text NOT NULL,
    email_inscrito text NOT NULL,
    telefone_inscrito text,
    codigo_qr text UNIQUE,
    criada_em timestamptz NOT NULL DEFAULT now(),
    CHECK (status <> 'CONFIRMADA' OR codigo_qr IS NOT NULL),
    CHECK (status <> 'PENDENTE_PAGAMENTO' OR (codigo_qr IS NULL AND valor_taxa > 0))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inscricao_ativa
    ON inscricoes (evento_id, participante_id)
    WHERE status IN ('CONFIRMADA', 'PENDENTE_PAGAMENTO');

CREATE INDEX IF NOT EXISTS idx_inscricoes_evento_status ON inscricoes (evento_id, status);
CREATE INDEX IF NOT EXISTS idx_inscricoes_participante_data ON inscricoes (participante_id, criada_em DESC);

ALTER TABLE participantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE inscricoes ENABLE ROW LEVEL SECURITY;
