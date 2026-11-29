# Particypa | UC-003: Inscrever-se em evento

Um participante identificado seleciona um evento e confirma seus dados. A API registra a inscrição após verificar o período, as vagas e a existência de inscrição ativa. Uma inscrição gratuita fica confirmada e recebe um QR Code. Uma inscrição paga reserva a vaga e fica pendente até seguir para o UC-004.

**Equipe:** Arthur Pedrinho de Paula, Guilherme Shimano Santana, Guilherme Henrique Viana Pichitelli Vitor e Gustavo Barbosa Bento.

## 1. Prepare o computador

Este roteiro usa o **Prompt de Comando do Windows (CMD)**. Instale o Git e o Node.js 22.13 ou superior, com npm. Para rodar a aplicação, escolha **Supabase**, que é o ambiente da entrega, ou **PostgreSQL local**, que usa o Docker Desktop. O roteiro dos testes automatizados também usa Docker.

- [Git para Windows](https://git-scm.com/install/windows)
- [Node.js](https://nodejs.org/pt-br/download)
- [Docker Desktop para Windows](https://docs.docker.com/desktop/setup/install/windows-install/)

Abra um CMD novo e confira as ferramentas:

```cmd
git --version
node -v
npm -v
```

## 2. Clone o repositório e instale as dependências

No Explorador, abra a pasta onde quer guardar o projeto. Clique na barra de endereço, digite `cmd` e pressione Enter. Execute os comandos:

```cmd
git clone https://github.com/Gus2207/plataforma-particypa.git
cd plataforma-particypa
npm ci
```

Se o GitHub pedir login, use uma conta com acesso ao repositório. Execute os próximos comandos na raiz do clone, onde estão `package.json` e `compose.yaml`.

## 3. Crie o `.env` e escolha o banco da aplicação

Em um clone novo, rode os comandos abaixo na raiz. Se já tiver um `.env`, pule o comando `copy` e preserve a chave `JWT_SECRET` que você já usa.

```cmd
copy .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
notepad .env
```

Cole a chave gerada em `JWT_SECRET` e siga **uma** das opções abaixo para configurar `DATABASE_URL`. O campo `TEST_DATABASE_URL` pode manter o valor do modelo para o passo 6. Salve o arquivo com **Ctrl+S**.

No PowerShell, use `Copy-Item .env.example .env` para copiar o modelo. No Git Bash, macOS ou Linux, use `cp .env.example .env` e abra o arquivo em um editor de texto.

### Opção A: Supabase (ambiente da entrega)

1. Peça ao grupo a senha do banco ou obtenha a URI em **Connect → Session pooler** no painel do projeto Supabase.
2. Confira se `supabase-ca.crt` está na raiz, ao lado do `package.json`. Se usar outro projeto Supabase, obtenha o certificado correspondente em **Database Settings**.
3. No seu `.env`, configure a linha abaixo. Substitua `SENHA_DO_BANCO` pela senha real do banco. Se ela tiver caracteres reservados em URLs, como `@`, `#` ou `&`, use a forma codificada.

```dotenv
DATABASE_URL=postgresql://postgres.qielgsefyoizgmgglnmv:SENHA_DO_BANCO@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=./supabase-ca.crt
```

Mantenha a senha, a URL completa e o `JWT_SECRET` no seu `.env` local. O banco de demonstração do grupo já foi inicializado. Para preparar um **novo banco de demonstração no Supabase**, execute `npm run db:init -- --demo` depois de configurar a URL do novo banco.

Referência: [Conexão PostgreSQL com TLS no Supabase](https://supabase.com/docs/guides/database/psql).

### Opção B: PostgreSQL local com Docker

1. Abra o Docker Desktop e aguarde **Engine running**.
2. No `.env`, use os endereços locais do `.env.example`. Se você já usava Supabase, substitua a `DATABASE_URL` pela primeira linha abaixo.

```dotenv
DATABASE_URL=postgresql://particypa:particypa_local@127.0.0.1:5432/particypa
TEST_DATABASE_URL=postgresql://particypa:particypa_local@127.0.0.1:5432/particypa_test
```

3. Salve o `.env` e execute:

```cmd
docker compose up -d --wait postgres
npm run db:init -- --demo
```

Espere o serviço `postgres` aparecer como **Healthy** antes do segundo comando. O `db:init` cria as tabelas e carrega os eventos e contas de demonstração. A mensagem esperada é **Banco inicializado com dados fictícios.**

## 4. Rode o Particypa

Com a opção escolhida no passo 3 configurada, execute na raiz do clone:

```cmd
npm run build
npm start
```

| Comando | Como saber que funcionou |
|---|---|
| `npm run build` | Aparece **built in …** e é criada a pasta `frontend/dist/`. |
| `npm start` | Aparece **Particypa disponível em http://127.0.0.1:3000** com as opções padrão. |

Deixe o terminal do `npm start` aberto e acesse [http://127.0.0.1:3000](http://127.0.0.1:3000). A página inicial deve mostrar **Entre no Particypa**. O endereço no navegador é o mesmo nas duas opções. O back-end se conecta ao banco definido em `DATABASE_URL`.

Se quiser conferir qual servidor a aplicação usa, execute o comando abaixo na raiz. Ele mostra o nome do servidor sem a senha.

```cmd
node --env-file=.env -e "try { console.log(new URL(process.env.DATABASE_URL).hostname) } catch { console.log('DATABASE_URL ausente ou invalida') }"
```

Um endereço que termina em `.pooler.supabase.com` indica o Supabase. `127.0.0.1` ou `localhost` indica o banco local. Se trocar o banco no `.env`, reinicie o servidor com `npm start`.

## 5. Teste o fluxo no navegador

As contas de demonstração usam a senha **`ParticypaDemo2026!`**. Faça login como `maria@example.test`. As contas `joao@example.test` e `ana@example.test` também estão disponíveis.

| Cenário | Como testar | Resultado esperado |
|---|---|---|
| Inscrição gratuita | Em **Eventos**, abra **Oficina de desenvolvimento web** e clique em **Confirmar inscrição** com os dados já preenchidos. Depois, atualize o comprovante com F5. | Aparece **Inscrição confirmada**, com o QR Code e o código de identificação. O código permanece igual após atualizar. |
| Inscrição duplicada | Volte à mesma oficina com a mesma conta e tente confirmar novamente. | Aparece **Você já possui uma inscrição ativa neste evento.** |
| Inscrição paga | Abra **Workshop de fotografia**, confira a taxa de **R$ 30,00** e confirme. | Aparece **Aguardando pagamento**. O QR Code fica indisponível enquanto a inscrição estiver pendente. |
| Evento indisponível | Abra **Visita ao observatório**, **Encontro de robótica** e **Mostra de cinema**. | As telas indicam, respectivamente, evento lotado, cancelado e fora do período. |
| Dados inválidos | Abra um evento disponível, digite apenas `a` no campo de nome e tente confirmar. | Aparece uma mensagem de validação, o campo fica assinalado e o foco vai para o aviso. |
| Privacidade do comprovante | Em **Minhas inscrições**, abra o comprovante de Maria e copie a URL. Saia, entre como João e cole a URL copiada no navegador. | Aparece **Inscrição não encontrada**. |

As inscrições ficam salvas. Se Maria já tiver se inscrito na oficina, use João para repetir o teste gratuito. Para o teste de privacidade, use o comprovante de Maria enquanto estiver logado como João.

## 6. Rode os testes automatizados

O roteiro da suíte usa um PostgreSQL local separado para manter os dados de teste fora do banco do grupo. Mantenha `TEST_DATABASE_URL` apontando para o banco `particypa_test` do `.env.example`. Os testes usam `TEST_DATABASE_URL` nos dois modos. A opção que você escolheu para a aplicação está em `DATABASE_URL`.

Abra o Docker Desktop e aguarde **Engine running**. Em outro CMD na raiz, execute os comandos abaixo. Se você já iniciou o PostgreSQL na opção B, basta executar `npm test`.

```cmd
docker compose up -d --wait postgres
npm test
```

Com o PostgreSQL **Healthy**, o resultado esperado é **10 testes aprovados e 0 falhas**. A suíte inicia sua própria instância da API e cria um esquema temporário no banco de testes. O servidor aberto no passo 4 pode ficar rodando.

Os cenários de concorrência incluem 20 participantes disputando 5 vagas, com 5 inscrições aceitas e 15 recusadas por lotação, e 10 pedidos simultâneos da mesma conta, com 1 inscrição aceita e 9 recusadas por duplicidade.

## Problemas comuns

| Sintoma | O que conferir |
|---|---|
| O Docker informa que a porta 5432 está em uso. | Conserve o banco já iniciado se ele for o do Particypa que você quer usar. Para subir um banco separado, ajuste a porta do lado esquerdo do mapeamento em `compose.yaml` e a porta das URLs locais no `.env`. |
| O servidor pede um `JWT_SECRET` válido. | Confira se existe um arquivo chamado `.env` na raiz e se você substituiu o valor de exemplo pela chave gerada. |
| O servidor pede o build da interface. | Rode `npm run build` e tente `npm start` novamente. |
| O navegador não abre a página. | Confira o endereço exibido pelo `npm start` e mantenha esse terminal aberto. |
| A aplicação não conecta ao Supabase. | Confira a URI do **Session pooler**, a senha do banco, o caminho do certificado em `sslrootcert` e se você iniciou o Node na raiz do clone. |
| A suíte pede `TEST_DATABASE_URL` ou não conecta. | Abra o `.env`, confira a URL do banco de testes e verifique se o PostgreSQL indicado nela está rodando. |

Para encerrar, pressione **Ctrl+C** no terminal do servidor. Se iniciou o PostgreSQL local com Docker, rode `docker compose down` na raiz para parar o contêiner e preservar os dados locais.

## Onde está cada parte

| Caminho | Conteúdo |
|---|---|
| `frontend/src/main.jsx` e `frontend/src/style.css` | Telas React, navegação, busca, filtros, formulário e exibição do QR Code. |
| `backend/src/app.js` | API Express, autenticação, validação e rotas. |
| `backend/src/inscricoes.js` | Regras de inscrição, transação de vagas, consultas e geração do código do QR. |
| `backend/sql/` | Estrutura do banco e dados fictícios. |
| `backend/test/uc003.test.js` | Testes de integração e concorrência. |
| [Relatório da implementação](docs/relatorio-uc003.md) | Escopo, decisões, requisitos, resultados e evidências. |
| [Guia de publicação e Jira](docs/publicacao-e-jira.md) | Configuração de deploy e correspondência de tarefas e branches. |
| `1bim/` e `trab-final-UC003/arquivos/` | Documentação e diagramas originais do grupo. |
