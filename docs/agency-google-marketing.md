# Google Hub na Gestão da Agência

- O simulador continua manual. Consulta opcional, somente leitura, dos recortes já armazenados de GA4 e Google Ads para as propriedades vinculadas da empresa ativa. Nenhuma chamada ao provedor, alteração de conta, sincronização ou criação de custos.
- A consulta exige sessão, empresa ativa, acesso Gestão da Agência (inclusive recorte do piloto), CRM e permissão financeira. O servidor corta a fonte pela empresa e alvo configurado. A UI descarta respostas de outro mês/empresa.
- Mostra um recorte por origem com início, fim e data da coleta. Não agrega sobreposições nem trata um recorte como total do mês. Mantém a moeda original de Ads; faltas não viram zero. Eventos e conversões atribuídos não comprovam vendas, receita ou caixa. Não há cálculo de ROAS real, pois a coleta existente não tem valor de conversão confirmado.
- Rota do Google Hub existente: GET /google-insights?mode=agency-marketing&month=AAAA-MM. Não alterar o deploy de produção sem homologar no ambiente seguro. Nenhum token do Google é usado nesta rota.
- Sequência de segurança: primeiro validar a Edge atualizada no ambiente isolado, depois habilitar REACT_APP_AGENCY_GOOGLE_MARKETING=true apenas no build de teste. O botão fica oculto por padrão para que o navegador não invoque versões antigas da Edge.
