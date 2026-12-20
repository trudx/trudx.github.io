# trudx

trudx é uma aplicação web para gestão de freelancers e pequenos negócios. A plataforma permite autenticar usuários, cadastrar e organizar clientes, tarefas, agenda e financeiro num só lugar.

## Funcionalidades

- Landing page de apresentação.
- Login com Supabase Auth e feedback por toasts.
- Proteção da área autenticada.
- Dashboard com navegação lateral.
- CRUD de clientes: criar, listar, editar e excluir.
- Kanban de tarefas: criar, editar, excluir, mover entre colunas configuráveis e gerenciar as próprias colunas.
- Busca por nome, contato ou status.
- Indicadores de clientes ativos e inativos.
- Configurações de nome, e-mail e senha.
- Assistente IA com chat flutuante, token pessoal e modelos pré-selecionados ou personalizados.
- MCP remoto de tarefas para Claude, ChatGPT e outras IAs, com token por conta e log de cada requisição.
- Logout automático após alteração de e-mail ou senha.
- Interface responsiva em estilo shadcn, com paleta monocromática.

## Assistente IA

Em **Configurações → Assistente IA**, escolha OpenRouter, OpenAI, Google Gemini ou DeepSeek, selecione um modelo e informe seu token de API. DeepSeek aceita token próprio, com V4.1 Flash, V4 Pro e modelo personalizado. O OpenRouter reúne modelos de vários provedores, incluindo Claude e DeepSeek. É possível testar a conexão antes de salvar e remover o token depois. Abra o chat pelo botão no canto inferior direito do dashboard.

O token fica no armazenamento local deste navegador, separado por conta; não é sincronizado com o Supabase nem protegido por um servidor de segredos. Mensagens e resultados das ferramentas são enviados ao provedor escolhido. As últimas três conversas ficam salvas por conta neste navegador, com até 40 mensagens por conversa e contexto recente limitado a 48 mil caracteres. O botão + abre uma nova conversa, o seletor restaura conversas recentes e a lixeira apaga a conversa selecionada. Ações antigas não são reenviadas nem repetidas ao restaurar o contexto. APIs podem cobrar pelo uso e exigir créditos próprios, independentemente de assinaturas de chat.

**Logs do navegador** estão disponíveis pelo ícone no chat e pelo botão em Configurações. O armazenamento local retém até 100 registros por conta; o 101º remove o mais antigo. A janela permite buscar, filtrar, limpar e baixar JSON. Registra console, erros não tratados, bloqueios de política de segurança e diagnóstico das chamadas de IA, ocultando tokens e senhas. Requisições registram provedor, endpoint sem credenciais, modelo, duração, status HTTP quando disponível e um ID de diagnóstico; mensagens do chat e corpos de requisição não são registrados. Se o armazenamento estiver bloqueado/cheio, a interface informa que os dados ficaram apenas em memória.

Falhas de transporte, timeout, autenticação, créditos e respostas inválidas são tratadas separadamente. Uma falha de `fetch` sem status HTTP não permite confirmar pelo JavaScript se a causa é CORS, DNS, TLS ou uma extensão: use o ID na janela de logs e a aba Rede do DevTools. O teste público de preflight do DeepSeek em 21/10/2026 aceitou a origem `https://trudx.github.io`; isso não comprova a causa de falhas em outro navegador ou rede.

Em `next dev`, o chat envia as chamadas para `/api/ai/<provedor>` na mesma origem do app. O Next encaminha a requisição para um dos endpoints oficiais fixos, com o token informado, sem persistir a chave no servidor. Isso evita depender do acesso direto do navegador às APIs durante o desenvolvimento; os logs identificam esse transporte como `local-proxy`. Ao alterar essa configuração, reinicie o servidor de desenvolvimento. O build de produção continua estático para GitHub Pages, com acesso direto ao provedor.

O catálogo em [`public/ai/mcp.json`](public/ai/mcp.json) alimenta um MCP interno via JSON-RPC, executado no navegador (`initialize`, `tools/list`, `tools/call`). Ele não publica um servidor MCP remoto. O executor permite consultar e alterar tarefas, colunas, clientes, agenda, financeiro, gastos fixos, bancos, categorias, grupos e referências de saldo, além de controlar cronômetros. As chamadas usam a sessão autenticada, filtros por usuário, validação de campos e referências e as políticas RLS existentes. Credenciais e operações administrativas não são expostas.

Análises e saldos reaproveitam as funções do dashboard e trabalham com centavos; criação e consulta de lançamentos usam reais. Eventos são criados com a tarefa correspondente e exigem escolher a coluna. Alterações da IA atualizam os dados nas telas abertas. O chat permite interromper novas ações e mostra quais já foram concluídas.

Modelos consultados em 21/10/2026 nas documentações de [OpenAI](https://developers.openai.com/api/docs/models), [Claude](https://platform.claude.com/docs/en/models/overview), [Gemini](https://ai.google.dev/gemini-api/docs/models), [DeepSeek](https://api-docs.deepseek.com/) e no [catálogo OpenRouter](https://openrouter.ai/api/v1/models). Modelos personalizados precisam oferecer suporte a ferramentas. Se um provedor direto bloquear acesso pelo navegador, use OpenRouter; a integração mantém a exportação estática do GitHub Pages.

## MCP remoto de tarefas

A aba **MCP / IA** (`/dashboard/mcp`) conecta IAs externas às tarefas da conta por um servidor MCP remoto (Streamable HTTP, sem estado), publicado como Edge Function do Supabase em `supabase/functions/mcp`. O front continua estático: a IA fala direto com a função.

- **Token**: um por conta, gerado no painel e salvo em `mcp_tokens`. "Gerar novo token" substitui o atual, que para de valer na hora; "Revogar acesso" apaga o token. Clientes com header enviam `Authorization: Bearer <token>`. Conectores compatíveis com token na URL aceitam `?token=<token>`.
- **Identificação da IA**: o `initialize` entrega instruções fixas, e toda ferramenta exige o argumento `ia` (`claude`, `chatgpt`, `gemini`...) e aceita `modelo`. O nome do cliente MCP informado no `initialize` também é registrado e serve de reserva quando a IA não se identifica.
- **Ferramentas**: `contexto_tarefas` (colunas, flags, clientes e data de hoje), `listar_tarefas`, `ver_tarefa`, `criar_tarefa`, `editar_tarefa` (inclusive mover de coluna e trocar flags) e `excluir_tarefa` (exige `confirmado=true`). Schemas estritos; colunas, clientes e flags são validados contra a conta.
- **Log**: cada requisição JSON-RPC vai para `mcp_logs` com IA, modelo, cliente MCP, sessão, ferramenta, argumentos, resposta, status, duração, IP e user agent. A aba mostra o resumo por IA, filtros, o detalhe de cada chamada e permite apagar o histórico. Logs com mais de 90 dias são removidos a cada nova conexão.

A função usa a chave secreta do projeto e filtra `user_id` em todas as consultas. Para ativar, rode [`supabase/sql/mcp-tarefas.sql`](supabase/sql/mcp-tarefas.sql) no SQL Editor e publique a função com `supabase functions deploy mcp` (`verify_jwt = false` já está em `supabase/config.toml`, porque a autenticação é pelo token do MCP).

### ChatGPT com OAuth

A aba **IAs tradicionais** apresenta a conexão do ChatGPT. Ela usa o endpoint
`https://<projeto>.supabase.co/functions/v1/mcp/oauth`. As integrações com token
continuam em `/functions/v1/mcp`.

1. No Supabase, confirme que o Auth bloqueia alteração de conta com tokens de
   clientes OAuth (GoTrue 2.198.0 ou posterior) e usa assinatura JWT assimétrica.
   Ative o servidor OAuth 2.1, configure a Site URL do Trudx e use
   `/oauth/consent` como Authorization Path.
2. Registre um cliente OAuth confidencial dedicado no Supabase, com
   `client_secret_basic` e a URL de retorno exibida pelo ChatGPT. Mantenha o
   registro dinâmico desativado se este for o único cliente. Use os endpoints
   e o emissor do documento de descoberta do Supabase Auth. O escopo solicitado
   pelo conector é `openid`.
3. Aplique [`supabase/sql/mcp-oauth.sql`](supabase/sql/mcp-oauth.sql) e cadastre
   o ID e a URL exata do recurso. Se o projeto já usa um Custom Access Token Hook,
   integre a regra do MCP ao hook existente antes de prosseguir.

   ```sql
   insert into mcp_private.oauth_clients (client_id, resource)
   values ('<id-do-cliente-oauth>', 'https://<projeto>.supabase.co/functions/v1/mcp/oauth');
   ```

4. Selecione `mcp_private.access_token_hook` como Custom Access Token Hook no
   Supabase. O hook associa esse cliente ao recurso e emite um papel exclusivo
   sem acesso direto via Data API. Configure `MCP_OAUTH_CLIENT_ID` nos secrets
   da Edge Function, publique a função e gere a versão estática do front com o
   mesmo ID em `NEXT_PUBLIC_MCP_OAUTH_CLIENT_ID`. No GitHub Pages, configure o ID
   como variável do repositório no GitHub Actions. Insira o client secret apenas
   na configuração do conector do ChatGPT.
5. Na conexão de teste, confira a descoberta e o desafio HTTP 401, autorize uma
   conta de teste e verifique a listagem de tarefas dessa conta. Teste também
   login e renovação do token, recusa de consentimento, acesso à Data API com o
   token OAuth e o endpoint legado. Para remover o acesso do ChatGPT, revogue a
   autorização OAuth no Supabase. O token de acesso emitido expira no prazo
   configurado para o JWT.

## Rotas

| Rota                  | Descrição                                  |
| --------------------- | ------------------------------------------ |
| `/`                   | Apresentação do projeto                    |
| `/login`              | Login do usuário                           |
| `/dashboard`          | Visão geral da área autenticada            |
| `/dashboard/clients`  | Gerenciamento de clientes                  |
| `/dashboard/tasks`    | Board Kanban para gerenciamento de tarefas |
| `/dashboard/mcp`      | Token e log do MCP remoto de tarefas       |
| `/dashboard/settings` | Configurações da conta                     |

## Stack

- Next.js 16 com App Router.
- React 19 e TypeScript.
- Supabase Auth e banco de dados.
- Tailwind CSS 4.
- Componentes locais baseados em shadcn/ui.
- Base UI para primitives acessíveis.
- Sonner para notificações.

## Como executar

### Pré-requisitos

- Node.js 22.13 ou superior.
- Um projeto Supabase configurado.

### Instalação

```bash
npm install
```

Crie um arquivo `.env` a partir do `.env.example`. Abra **Connect** no painel do
projeto Supabase e copie a URL completa do projeto e a chave publicável:

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Inicie o ambiente de desenvolvimento:

```bash
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000`.

## Scripts

| Comando         | Uso                                         |
| --------------- | ------------------------------------------- |
| `npm run dev`   | Inicia o servidor de desenvolvimento        |
| `npm run build` | Gera o build de produção                    |
| `npm run start` | Serve o site estático de `out/` após o build |
| `npm run lint`  | Executa o ESLint                            |

## Organização do código

```text
app/                 Rotas e páginas do App Router
app/dashboard/       Área autenticada e telas do CRUD
components/ui/       Primitives reutilizáveis inspiradas no shadcn/ui
hooks/               Autenticação, perfil, logout e clientes
lib/                 Utilitários e configuração compartilhada
public/               Arquivos estáticos
```

## Pacotes utilizados

### Dependências de aplicação

| Pacote                                | Uso resumido                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `@base-ui/react`                      | Primitives acessíveis para botões, inputs, dialogs e outros componentes de UI. |
| `@dnd-kit/core` e `@dnd-kit/sortable` | Drag-and-drop acessível para o board de tarefas.                               |
| `@supabase/ssr`                       | Suporte do Supabase para cenários SSR e integração com frameworks.             |
| `@supabase/supabase-js`               | Cliente JavaScript usado para autenticação e operações no Supabase.            |
| `class-variance-authority`            | Criação de variantes tipadas para componentes como Button e Badge.             |
| `clsx`                                | Composição condicional de classes CSS.                                         |
| `cmdk`                                | Base para interfaces de comandos e busca rápida.                               |
| `embla-carousel-react`                | Motor de carrossel para React.                                                 |
| `input-otp`                           | Componentes para entrada de códigos OTP.                                       |
| `lucide-react`                        | Biblioteca de ícones React.                                                    |
| `next`                                | Framework principal da aplicação.                                              |
| `@teispace/next-themes`               | Tema persistido no navegador e aplicado pelo App Router antes da hidratação.  |
| `react`                               | Biblioteca de construção da interface.                                         |
| `react-day-picker`                    | Seletor de datas.                                                              |
| `react-dom`                           | Renderização do React no navegador.                                            |
| `react-resizable-panels`              | Painéis redimensionáveis.                                                      |
| `recharts`                            | Gráficos e visualizações de dados.                                             |
| `sonner`                              | Toasts de sucesso, erro e aviso.                                               |
| `tailwind-merge`                      | Mesclagem inteligente de classes Tailwind.                                     |
| `zod`                                 | Validação e definição de schemas TypeScript/JavaScript.                        |

### Dependências de desenvolvimento

| Pacote                 | Uso resumido                                 |
| ---------------------- | -------------------------------------------- |
| `@tailwindcss/postcss` | Integração do Tailwind CSS com PostCSS.      |
| `@types/node`          | Tipos TypeScript para APIs do Node.js.       |
| `@types/react`         | Tipos TypeScript para React.                 |
| `@types/react-dom`     | Tipos TypeScript para React DOM.             |
| `eslint`               | Linter para identificar problemas no código. |
| `eslint-config-next`   | Regras do ESLint específicas para Next.js.   |
| `tailwindcss`          | Framework utilitário de estilos.             |
| `typescript`           | Tipagem estática e compilação TypeScript.    |

> O projeto usa componentes locais inspirados no shadcn/ui. Por isso, `shadcn/ui` não aparece como uma dependência única no `package.json`; os componentes ficam versionados em `components/ui`.
