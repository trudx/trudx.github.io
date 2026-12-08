# Publicar Trudx Tarefas no ChatGPT

O plugin usa um cliente OAuth dedicado. Cada instalação autoriza a própria
conta do Trudx. O Client Secret fica na OpenAI Platform.

1. Publique `worker.mjs` como Cloudflare Worker em um hostname HTTPS que
   você possa controlar. Configure `SUPABASE_URL` com a URL do projeto. O
   endpoint de produção no Worker é `https://<hostname>/mcp`.
2. Configure `MCP_OAUTH_RESOURCE_URL` na Edge Function com esse endpoint.
   Use a mesma URL na coluna `resource` em `mcp_private.oauth_clients` para o
   cliente cadastrado. Publique a Edge Function após configurar também
   `MCP_OAUTH_CLIENT_ID`, o hook e a tela de consentimento descritos no
   [README principal](../../README.md#chatgpt-com-oauth).
3. Gere o ZIP com o Client ID público e o nome da identidade desenvolvedora
   verificada na OpenAI Platform. Os links públicos podem ser omitidos no
   rascunho, mas precisam estar disponíveis antes da revisão.

   ```sh
   python3 integrations/chatgpt/package.py \
     --mcp-url https://SEU-WORKER/mcp \
     --supabase-url https://SEU-PROJETO.supabase.co \
     --client-id SEU-CLIENT-ID \
     --developer "Nome verificado" \
     --output /tmp/trudx-tarefas.zip
   ```

   Use `--support-url`, `--privacy-url` e `--terms-url` na versão para revisão.

4. Envie o ZIP no [portal de plugins](https://platform.openai.com/plugins).
   Na conexão do MCP, configure no Worker `OPENAI_APPS_CHALLENGE` com o valor
   exato mostrado pelo portal. Cadastre no cliente OAuth do Supabase a URL de
   retorno desse mesmo portal e informe o Client Secret apenas na OpenAI
   Platform.
5. Teste a conexão com duas contas de teste e confirme que cada uma só acessa
   as próprias tarefas. No portal, preencha as justificativas das anotações,
   os casos de teste e a gravação da demonstração. Envie para revisão.
6. Após aprovação e publicação, configure `NEXT_PUBLIC_CHATGPT_PLUGIN_URL`
   com o link público do plugin nas variáveis do GitHub Actions e publique o
   site. A aba IAs tradicionais passa a oferecer o botão para abrir o plugin.
