INSERT INTO eventos (
    id, titulo, descricao, local, tipo, regiao, tema, data_evento,
    inscricoes_inicio, inscricoes_fim, capacidade, taxa, cancelado
) VALUES
    ('20000000-0000-4000-8000-000000000001', 'Oficina de desenvolvimento web',
        'Exercícios práticos de desenvolvimento para a web.', 'Maringá · UEM, Bloco C56', 'Oficina', 'Norte do Paraná', 'Tecnologia',
        now() + interval '30 days', now() - interval '1 day', now() + interval '29 days', 30, 0, false),
    ('20000000-0000-4000-8000-000000000002', 'Workshop de fotografia',
        'Encontro prático sobre enquadramento e luz.', 'Maringá · UEM, Bloco E34', 'Workshop', 'Norte do Paraná', 'Arte',
        now() + interval '31 days', now() - interval '1 day', now() + interval '30 days', 15, 30, false),
    ('20000000-0000-4000-8000-000000000003', 'Visita ao observatório',
        'Visita guiada em uma turma reduzida.', 'Maringá · UEM, Bloco D67', 'Visita', 'Norte do Paraná', 'Ciência',
        now() + interval '32 days', now() - interval '1 day', now() + interval '31 days', 1, 0, false),
    ('20000000-0000-4000-8000-000000000004', 'Encontro de robótica',
        'Apresentações de projetos de robótica.', 'Maringá · UEM, Bloco C56', 'Encontro', 'Norte do Paraná', 'Tecnologia',
        now() + interval '33 days', now() - interval '1 day', now() + interval '32 days', 20, 0, true),
    ('20000000-0000-4000-8000-000000000005', 'Mostra de cinema',
        'Exibição de curtas da comunidade acadêmica.', 'Maringá · UEM, Bloco E34', 'Mostra', 'Norte do Paraná', 'Arte',
        now() + interval '34 days', now() - interval '6 days', now() - interval '1 day', 20, 0, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO inscricoes (evento_id, participante_id, status, valor_taxa, nome_inscrito, email_inscrito, codigo_qr)
VALUES (
    '20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003',
    'CONFIRMADA', 0, 'Ana Ribeiro', 'ana@example.test', replace(gen_random_uuid()::text, '-', '')
)
ON CONFLICT (evento_id, participante_id) WHERE status IN ('CONFIRMADA', 'PENDENTE_PAGAMENTO') DO NOTHING;
