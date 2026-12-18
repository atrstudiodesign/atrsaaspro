# Piloto Gestão da Agência

Prévia apenas: configurar REACT_APP_AGENCY_PILOT=true e REACT_APP_AGENCY_PILOT_TENANT_ID para o tenant de teste. Não habilitar em produção antes do aceite. A área reusa as rotas de CRM e Propostas e as permissões do servidor; não adiciona endpoint, migração nem dependência. Desligar a flag remove as ações sem tocar nos registros.

Premissas de cenário são temporárias nesta etapa e não são persistidas. O total recebido por oportunidade permanece indisponível até validar vínculo financeiro. O piloto não redireciona comportamentos legados fora da nova seção.

Aceite: com login autorizado do tenant configurado, abrir CRM > Gestão da Agência; selecionar oportunidade e preencher premissas; revisar no editor existente; conferir rascunho em EUR e 2 parcelas sem cobrança. Outro tenant e perfil cliente não devem ver a seção nem o handoff. Conferir PDF (sem dados internos), mobilidade e três propostas internas antes da liberação.


### Premissas temporárias dos cenários

O cenário base usa a probabilidade individual sem ajuste. Conservador e otimista permitem editar os pontos percentuais e restaurar os valores iniciais (−15/+15). Ajuste inválido não produz previsão. Os cenários não gravam dados no CRM e não alteram valores ganhos nem recebidos.
