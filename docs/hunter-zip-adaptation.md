# Adaptação do ZIP CAÇADOR-DE-LEADS

Escopo: incorporar funcionalidades ao SaaS ATR Studio, mantendo AppLayout, tema, navegação e componentes existentes. Acesso exclusivo do super admin proprietário.

## Constatações no código recebido

- leadSearch.js lê chaves no navegador; substituir pelas conexões servidor/Vault já preparadas.
- Diversos arquivos usam __B44_DB__ com fallback que devolve listas vazias e objetos vazios. O pacote exportado não comprova persistência funcional.
- useLeadAutomation.js abre popup e marca enviado por ação local; não comprova envio ou entrega WhatsApp.
- leadValidator.js valida formato e limita números; isso não confirma existência de contatos nem valida probabilidade de fechamento.
- PropostaAutomaticaModal pede à IA valores estimados e considera site lento/desatualizado sem medição. Usar serviços/preços cadastrados e revisão no módulo Propostas.

## Matriz de adaptação

| Recurso do ZIP | Destino no SaaS | Situação |
| --- | --- | --- |
| Busca Places + Gemini | Caçador / conexões privadas | Preparado no PR 44; chaves reais e publicação pendentes |
| Enriquecimento e verificação | Auditoria com fontes e sugestões revisáveis | Preparado no PR 44 |
| Pixel, GTM e dados estruturados | Relatório técnico atual | Acrescentada detecção no HTML com limitações explícitas |
| Múltiplas oportunidades | Software + extras no CRM existente | Encaminhamento já preparado; depende da migração de auditoria |
| Pipeline e follow-up | CRM e Follow-up atuais | Handoff preparado; adaptar atalhos e homologar fluxos adicionais |
| Proposta automática | Propostas & Orçamentos atuais | Integração direta da ficha ao editor ainda pendente |
| WhatsApp automático | Integração oficial do SaaS | Exige verificar conexão, worker, consentimento e callbacks; popup não substitui envio |
| E-mail frio | Integração de e-mail e rascunho revisável | Pendente de conexão e implementação |
| Radar, mapa e indicadores | Dados reais do CRM | Pendente de adaptação; não usar ticket/probabilidade inventados |
| Motores especializados | Catálogo de nichos e critérios verificáveis | Pendente de adaptação completa; critérios do ZIP são hipóteses |

## Critérios para homologação

Verificar isolamento entre empresas e perfis; testar busca com as chaves reais; conferir auditoria com fonte disponível e indisponível; impedir duplicação no CRM; preservar preço/escopo do catálogo; testar proposta, contrato e follow-up vinculados; comprovar estados de envio por resposta do provedor. Build e testes locais não substituem esses testes autenticados.

Não importar Layout.jsx, AdminShell.jsx, index.css, tailwind.config.js ou as páginas visuais do ZIP. Não importar fixtures para dados de clientes. Nenhuma publicação ou migração de produção foi realizada nesta etapa.
