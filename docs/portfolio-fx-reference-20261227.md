# Etapa 4 — referência cambial e Command Center

O catálogo comercial brasileiro continua sendo a origem das estimativas: Essencial R$29,90, Profissional R$49,90 e Completo R$79,90, conferidos com `subscription_plans` em 26/12/2026. O checkout autenticado segue consultando o catálogo real/Asaas e recebe somente `plan_id`. Não alteramos contrato, recorrência, preço cobrado, currency das propostas, gateway, assinatura, licença, banco ou permissões.

## Câmbio indicativo

- Fonte única: CSV de fechamento publicado pelo Banco Central do Brasil. [Tabela de moedas](https://ptax.bcb.gov.br/ptax_internet/consultarTabelaMoedas.do?method=consultaTabelaMoedas), [conversor oficial](https://www.bcb.gov.br/conversao), [boletim verificado](https://www4.bcb.gov.br/Download/fechamento/20261224.csv).
- O CSV de 24/12 contém USD, EUR e AOA. As taxas são BRL por unidade estrangeira. Indicativo = BRL / média(compra, venda), com arredondamento somente na exibição. Somente preços em BRL são comerciais. Não é cotação de execução, liquidação ou faturação fiscal. Não substitui taxa real do provedor.
- API pública somente leitura, `GET /api/fx-rates`, origem suportada fixa sem URLs aceitos do solicitante. Quatro dias úteis no máximo por tentativa, timeouts, cache, single-flight, backoff, data em São Paulo, fonte e URL verificáveis. Feriados/finais de semana usam boletim anterior publicado. Se o boletim estiver ausente, incompleto ou tiver mais de 7 dias, não exibir cifra estrangeira; preço BRL permanece. Cache não persiste nem modifica preços.
- Página inicial e /planos: BRL/EUR/USD/AOA, carimbo, origem BRL. Cadastro mantém 30 dias sem cobrança automática. O anúncio existente de fidelidade de 12 meses do Essencial não é adesão automática: formalizar termos antes do aceite; não presumir fidelidade para outros planos, para teste grátis ou assinatura mensal. Checkout não assume prazo/multa nova.
- O Command Center mostra o câmbio de referência separado das quatro abas operacionais, sem conversão de receita. Adapters existentes são preservados: Adega usa exclusivamente os dados Adega; OS separa cadastro/assinatura e aquisição Google, e permanece bloqueado se a ponte autorizada não confirmar; Bella tem fonte operacional Firebase ainda não conectada (não substituir por Supabase não comprovado); SaaS exibe suas próprias métricas. Nenhum JWT desabilitado nem credencial repassada.

## Recebimento internacional

Apenas preparação. Validar conta Wise empresarial EUR e dados SEPA; cartão requer confirmação de elegibilidade e moeda de liquidação do CNPJ ATR. MB WAY não está disponível no Stripe para comerciantes BR e não suporta débito automático recorrente; MULTICAIXA exige identificação de comerciante e acordo com banco/adquirente habilitado. Não ativar, contratar conta ou cobrar até validar. Fontes https://docs.stripe.com/payments/mb-way e https://emis.ao/pt/parceiros/.

## Verificação

Testes node de parser, datas, ausência/inconsistência, isolamento da origem, cache, request sem parâmetro, falha segura. Chromium testa a compilação de /, /planos, /registrar em desktop e celular com resposta cambial sintética explicitamente isolada; não cria cadastro, não chama WhatsApp nem checkout. Testes existentes de navegação e APIs privadas continuam válidos, sem alteração de guardas. Homologação definitiva da versão publicada e login real são posteriores à aprovação do merge. 
