-- Demonstração: a senha é recebida já protegida com bcrypt pelo script init-db.js.
INSERT INTO participantes (id, nome, email, telefone, senha_hash) VALUES
    ('10000000-0000-4000-8000-000000000001', 'Maria Souza', 'maria@example.test', '(44) 99999-0001', $1),
    ('10000000-0000-4000-8000-000000000002', 'João Lima', 'joao@example.test', '(44) 99999-0002', $1),
    ('10000000-0000-4000-8000-000000000003', 'Ana Ribeiro', 'ana@example.test', null, $1)
ON CONFLICT (id) DO NOTHING;
