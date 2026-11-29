# Publicação e Jira

## Publicar o UC-003

A aplicação é um único serviço HTTP. O Express serve a interface compilada e a API no mesmo domínio. Para demonstrar em ambiente hospedado, use um PostgreSQL dedicado à demonstração e um provedor que termine HTTPS no domínio público do serviço.

1. Crie um PostgreSQL vazio ou um projeto Supabase de demonstração. Obtenha a conexão PostgreSQL com TLS habilitado. Para Supabase, use o pooler em modo sessão se o ambiente precisar de IPv4. Mantenha a URL e os segredos no ambiente do servidor.
2. Configure `DATABASE_URL` com a conexão do ambiente hospedado. Inicialize a estrutura com `npm run db:init`. Para uma demonstração pública, configure `DEMO_PASSWORD` com uma senha de até 72 bytes, execute `npm run db:init -- --demo` e forneça a senha fictícia aos avaliadores por um canal privado. O seed preserva contas já existentes, incluindo suas senhas.
3. Use `npm ci && npm run build` para compilar e `npm start` para iniciar. Como alternativa, o repositório traz um `Dockerfile` que executa as mesmas etapas de compilação.
4. Configure `NODE_ENV=production`, `HOST=0.0.0.0`, um `JWT_SECRET` aleatório e `PORT` conforme o provedor. `SHOW_DEMO_HINT=true` ativa apenas a mensagem de demonstração da tela de login.
5. Abra a URL pública via HTTPS, entre na conta fictícia e repita os dois cenários de inscrição. Confirme que a sessão usa cookie `Secure`, que a API responde no mesmo domínio e que o navegador mantém a sessão ao atualizar o comprovante.

A configuração hospedada depende de acesso ao provedor e ao banco do grupo. Os testes registrados no relatório usaram um PostgreSQL local.

## Relacionar o trabalho ao Jira

A exportação indica OS-27, OS-28, OS-29, OS-31 e OS-32 como tarefas abertas. Confirme a branch base e as convenções com o grupo antes de abrir os PRs.

| Tarefa | Branch sugerida | Arquivos ou ação |
|---|---|---|
| OS-27 · Banco de dados | `OS-27-banco-de-dados` | `backend/sql/`, inicialização e configuração local do PostgreSQL. |
| OS-28 · Back-end | `OS-28-backend` | API Express e suíte de testes. |
| OS-29 · Interface | `OS-29-interface` | `frontend/` e integração com a API. |
| OS-31 · Infraestrutura no GitHub | `OS-31-infraestrutura` | Workflow de CI em `.github/workflows/ci.yml` e configuração de publicação. |
| OS-32 · Branches das tarefas | `OS-32-branches` | Controle da criação e vinculação das branches às tarefas. |

Para integrar a entrega, extraia o pacote sobre uma cópia de trabalho atualizada do repositório e revise as mudanças com `git status`. Crie as branches no repositório do grupo, preservando os commits e os arquivos que já estiverem nele. Banco, API e interface podem ser integrados nessa ordem para respeitar suas dependências. Vincule cada PR à tarefa correspondente e atualize os cartões depois da revisão.
