// Returned only after the guest link and its complete project scope are validated.
export function commercialTerms(project: {id:string; tenant_id:string; client_id:string}) {
  if (project.id !== "09666e4d-2edd-4276-b2f3-58b2fd69df35" || project.tenant_id !== "d400a7f3-caa7-49f8-821d-0ead9302612b" || project.client_id !== "4fa417db-7829-4a70-9aaa-28b75ad6dff4") return null;
  return {
    title: "CONDIÇÕES COMERCIAIS — DAVID JONES",
    currency: "EUR",
    payment_status: "paid",
    services: [
      ["Instalação e personalização Shopify", 59000],
      ["SEO e Google Search Console", 6000],
      ["Meta Business, Google Ads e GA4", 20000],
      ["Configuração de redes sociais", 10000],
      ["TikTok e apoio ao TikTok Live", null],
      ["Garantia e suporte por três meses", null],
    ],
    total_cents: 95000, received_cents: 95000, balance_cents: 0,
    installments: [
      {label: "1.ª prestação", date: "27/11/2026", amount_cents: 21833, status: "paid"},
      {label: "2.ª prestação", date: "15/12/2026", amount_cents: 21833, status: "paid"},
      {label: "3.ª prestação", date: "05/01/2027", amount_cents: 21834, status: "paid"},
    ],
    benefits: [
      "Três meses de garantia e suporte técnico.",
      "Cadastro inicial de dez produtos.",
      "Cadastro de até 50 produtos adicionais.",
      "Monitorização das integrações digitais.",
      "Acompanhamento técnico de SEO.",
      "Ajustes e melhorias no âmbito contratado.",
      "Relatórios mensais de desempenho.",
      "Configuração do TikTok e apoio ao TikTok Live sem custo adicional.",
    ],
    deadlines: [
      ["Início do projeto", "23/11/2026"],
      ["Conclusão prevista da loja", "30/11/2026"],
      ["Acompanhamento técnico", "três meses após a publicação"],
    ],
    external_validation: "As integrações externas estão sujeitas aos procedimentos de validação e aprovação dos respetivos fornecedores.",
    exclusions: ["Edição de imagens e vídeos.", "Gestão da loja Shopify.", "Gestão de redes sociais.", "Gestão de anúncios e campanhas.", "Subscrições, aplicações e taxas externas.", "Investimentos em publicidade."],
    conditions: [
      "Os valores permanecem fixados em euros, independentemente das variações cambiais.",
      "Os vencimentos permanecem válidos mesmo em caso de entrega antecipada.",
      "A ATR Studio não é responsável por falhas, indisponibilidade ou limitações de funcionalidades de plataformas externas que não resultem das suas próprias intervenções.",
      "A rescisão antecipada e injustificada está sujeita às condições e à penalização previstas nos termos de prestação de serviços.",
      "Investimento de 950,00 € integralmente pago. Saldo a liquidar: 0,00 €.",
      "A aprovação deste documento formaliza as condições comerciais atualizadas.",
    ],
  };
}
