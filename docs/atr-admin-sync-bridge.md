# ATR Admin → ATR SaaS: mirror operacional (v1)

## Escopo e isolamento
- Fonte: ATR Admin (Supabase do site), inventário real de clientes e projetos.
- Destino: registro `public.atr_admin_sync_snapshots` no tenant ATR Studio já validado.
- O espelho não altera cadastros `clients`, `projects`, contratos ou lançamentos financeiros do SaaS.
- Inclui somente UUID/nome de clientes e UUID/título/status/relação de projetos; não transporta e-mails, documentos ou credenciais.
- Leitura no SaaS: JWT válido, empresa ativa e permissão `clients.read` + RLS.
- Escrita: somente Edge Function `atr-admin-sync`, com HMAC-SHA256, timestamp de 5 minutos e snapshot monotônico.
- A operação de envio é manual no painel ATR Admin; agendamento automático ainda não foi implantado.

## Configuração necessária (separada do Git)
1. Gerar segredo aleatório com no mínimo 32 bytes, usando um gerenciador de segredos. Nunca inserir no frontend ou no Git.
2. Armazenar o mesmo valor no Supabase Vault do projeto ATR SaaS, nome `atr_admin_sync_shared_key`.
3. Criar variável criptografada de produção `ATR_SAAS_SYNC_SECRET` no projeto Vercel `studio`.
4. Criar variável `ATR_SAAS_SYNC_URL` com `https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/atr-admin-sync` no mesmo projeto.
5. Fazer novo deploy de produção do ATR Admin para carregar as variáveis, autenticar como administrador e acionar **Sincronizar inventário com SaaS**.
6. Conferir o estado em **Conta Google → Inventário ATR Admin ↔ SaaS**, no tenant ATR Studio.

**Estado:** a credencial compartilhada não foi instalada automaticamente: o ambiente de execução bloqueou a transferência de segredos entre os provedores. Sem essa configuração, o endpoint retorna 503 e não declara sincronização concluída.

## Operação e testes
- O Admin exige sessão de administrador e verifica a origem antes do envio.
- O SaaS rejeita assinaturas inválidas, snapshots antigos, registros malformados e tentativas de envio para outro tenant.
- O limitador do CRM é um contador PostgreSQL atômico: 120 requisições/minuto por usuário autenticado; 429 em excesso e falha fechada em erros.
- Testes de RLS sem vínculo: `supabase/tests/tenant_isolation_access.sql`.
- Homologação com duas contas reais de tenants diferentes continua necessária antes de afirmar isolamento ponta a ponta.
