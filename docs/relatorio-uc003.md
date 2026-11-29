# Relatório de implementação do UC-003

## Escopo

O caso de uso **Inscrever-se em evento** permite ao participante identificado consultar um evento, visualizar a taxa, confirmar seus dados e solicitar uma inscrição. O sistema trata dados inválidos, duplicidade, lotação, cancelamento e período de inscrição. Para evento gratuito, disponibiliza o QR Code. Para evento pago, registra a inscrição pendente e sinaliza o encaminhamento para o UC-004.

## Arquitetura

A interface em React comunica-se em JSON com a API REST em Node.js e Express. A API serve também os arquivos compilados da interface, o que permite usar um único domínio. O pacote `pg` acessa o PostgreSQL. O modelo separa participantes, eventos e inscrições.

Depois de validar os dados, a API inicia uma transação, trava a linha do evento, verifica disponibilidade e grava a inscrição. Solicitações concorrentes para o mesmo evento aguardam a liberação da linha e recontam as inscrições ativas. O índice único parcial garante uma inscrição ativa por participante e evento. Inscrições pendentes de pagamento reservam vaga, conforme o fluxo do UC-004 na especificação do grupo.

O formulário exige nome e e-mail e oferece telefone opcional, conforme o conjunto de dados proposto no plano. A sessão usa JWT em cookie HttpOnly e SameSite Strict. Na configuração de publicação, o cookie também usa Secure. O QR contém um identificador opaco aleatório. As rotas verificam a titularidade da inscrição antes de devolver o comprovante ou o código.

## Rastreabilidade dos requisitos

| Requisito | Onde é atendido | Verificação |
|---|---|---|
| RF-004 · Solicitar inscrição | Formulário e `POST /api/eventos/:id/inscricoes`. | Inscrição confirmada ou pendente e persistência no PostgreSQL. |
| RF-005 · Validar vagas e duplicidade | Serviço de inscrições, transação e índice `uq_inscricao_ativa`. | Tentativas em evento lotado e repetição da inscrição. |
| RF-008 · Disponibilizar QR Code | Código único persistido, rota de QR e comprovante. | Mesmo código após nova consulta. A rota recusa inscrições pendentes. |
| RNF-002 · Integridade | Bloqueio por evento, contagem e gravação na mesma transação. | Vinte participantes e cinco vagas. Dez solicitações da mesma conta. |
| RNF-004 · Privacidade | Consulta restrita ao dono, QR opaco e RLS habilitada nas três tabelas. | Outro participante recebe HTTP 404 ao consultar inscrição ou QR. |
| RNF-005 · Comunicações | Serviço único com configuração de cookie Secure e suporte a publicação atrás de HTTPS. Segredos são variáveis do servidor. | Publicação HTTPS depende do ambiente do grupo. |
| RNF-008 · Acessibilidade | Busca, filtros e inscrição com rótulos, foco de teclado visível e erros textuais associados aos campos. | Verificações no navegador e auditoria automatizada nas telas do UC-003. |

## Regras de negócio e sua relação com o UC-003

| Regra | Tratamento | Verificação |
|---|---|---|
| RN-001 · Autenticação | Login antes da consulta ou inscrição. | Requisições sem sessão retornam HTTP 401. |
| RN-003 · Mensagens diretas | Comunicação entre usuários é funcionalidade de outro fluxo. | Aplicação fora do escopo do UC-003. |
| RN-004 · Busca pela tela inicial | Lista de eventos após a autenticação. | Selecionar um evento na listagem abre o detalhe. |
| RN-005 · Pesquisa por nome | Campo de busca na tela de eventos. | Buscar “observatorio” encontra “Visita ao observatório”. |
| RN-006 · Filtros | Local, data, tipo, região, preço e tema na listagem. | Selecionar “Pago” restringe a lista aos eventos com taxa. |
| RN-007 · Detalhes do evento | Local, taxa, data, horário e tipo antes da inscrição. | Conferir as informações na tela do evento antes de confirmar. |
| RN-009 · Pagamento especializado | A inscrição paga termina pendente e é encaminhada ao UC-004. | Inscrição paga retorna `PENDENTE_PAGAMENTO` e QR indisponível. |
| RN-017 · Informações para publicar eventos | Os dados mínimos usados pelo UC-003 estão nos eventos de demonstração. | Publicar e gerenciar eventos pertence ao fluxo de organização. |

## Resultados da integração

Ambiente de teste com Node.js 24.22.3 e PostgreSQL 17.12. A inicialização com dados fictícios foi executada duas vezes no mesmo banco. Os testes executam a aplicação HTTP real e acessam um esquema descartável de um banco separado.

| Cenário de concorrência | Resultado |
|---|---|
| 20 participantes disputam 5 vagas. | 5 inscrições criadas e 15 rejeitadas por lotação. |
| 10 solicitações simultâneas da mesma conta. | 1 inscrição criada e 9 rejeitadas por duplicidade. |

**Resultado de `npm test`** — 10 testes executados, 10 aprovados.

## Verificação no navegador

No Chromium 158, o fluxo de login funcionou por teclado. Foram verificados busca por nome, filtro por preço, foco na mensagem de validação, inscrição gratuita, retorno de duplicidade, inscrição paga, consulta após recarregar a página, lista de inscrições e tentativa de consultar o comprovante com outra conta.

O axe-core 4.14.1 retornou **zero violações nas cinco telas auditadas** para as verificações automatizadas WCAG 2.0 e 2.1 níveis A e AA. A auditoria incluiu login, listagem, formulário com erro, confirmação e pendência em uma janela de 390 px.

- [Inscrição confirmada com QR Code](evidencias/inscricao-confirmada.png)
- [Inscrição pendente em tela móvel](evidencias/inscricao-pendente-mobile.png)
- [Resultados brutos do axe-core](evidencias/axe-resultados.json)
