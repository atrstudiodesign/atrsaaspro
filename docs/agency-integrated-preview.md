# Validação da prévia integrada

Área em CRM > Gestão da Agência, visível apenas para o tenant indicado em REACT_APP_AGENCY_PILOT_TENANT_ID quando a flag REACT_APP_AGENCY_PILOT=true estiver ativa. Clientes não entram. Simuladores financeiros exigem REACT_APP_AGENCY_FINANCE=true e finance.read (ou Super Admin autorizado no tenant de teste).

O workflow ATR Agency Synthetic Browser compila outra cópia com /mock, dados sintéticos e nenhuma credencial. Exercita CRM → cálculo → revisão → rascunho, seleção de abas, bloqueio do módulo financeiro para perfil sem permissão, segundo tenant e cliente. O teste do navegador não substitui a validação de duas contas reais de homologação, precedida de uma confirmação de que o backend é isolado.

Na prévia do Vercel, flags fechadas por padrão. Não apontar o teste autenticado para o banco de produção. Não aplicar a migração de histórico ou publicar a Edge Function antes da revisão e aceite no ambiente isolado.
