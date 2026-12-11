const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
const money = (value, currency = "BRL") => { if (!["BRL","EUR","USD"].includes(currency)) throw new Error("Moeda não suportada"); return Number(value || 0).toLocaleString(currency === "EUR" ? "pt-PT" : currency === "USD" ? "en-US" : "pt-BR", { style: "currency", currency }); };
const date = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";
const defaultLogo = () => `${window.location.origin}/atrstudio-logo.png`;
const safeColor = (value) => /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value) : "#00C853";
const safeSignature = (value) => /^data:image\/(png|jpeg);base64,/i.test(String(value || "")) ? String(value) : "";

export function formatDocumentMoney(value, currency = "BRL") { return money(value, currency); }
export function formatDocumentDate(value) { return date(value); }

export function documentIssuerFromUser(user) {
  const tenant = user?.tenant || {};
  const brand = tenant.brand || {};
  const settings = tenant.settings || {};
  const isAtr = /atr/i.test(String(tenant.name || user?.tenant_name || "ATR Studio"));
  return {
    legal_name: tenant.legal_name || tenant.name || user?.tenant_name || "ATR Studio",
    tax_id: tenant.tax_id || "",
    phone: tenant.phone || (isAtr ? "+55 11 93902-6928" : ""),
    email: tenant.email || "",
    website: brand.website || settings.website || (isAtr ? "https://atrstudio.com.br" : ""),
    city_label: [tenant.address?.city, tenant.address?.state].filter(Boolean).join(" · ") || (isAtr ? "São Paulo · Brasil" : ""),
    slogan: settings.document_slogan || (isAtr ? "Ideias que viram presença" : ""),
    address: tenant.address || {},
    logo_url: brand.logo_url || defaultLogo(),
    primary_color: brand.primary_color || "#00C853",
    footer: settings.document_footer || "",
  };
}

function renderReceipt({ type, number, title, subtitle, recipient, rows, total, notes, issuer, sections, currency = "BRL" }) {
  const issuerName = issuer.legal_name || "ATR Studio";
  const client = recipient.find((item) => /cliente/i.test(item?.label || ""))?.value || "—";
  const validity = recipient.find((item) => /validade/i.test(item?.label || ""))?.value || "—";
  const payment = sections.find((section) => /pagamento|condiç/i.test(section?.title || ""))?.content || "A combinar";
  const rowHtml = rows.length ? rows.map((row) => `<div class="r-item"><div><b>${esc(row.description)}</b><span>${esc(row.quantity ?? 1)} x ${row.unit != null ? money(row.unit, currency) : "—"}</span></div><strong>${row.total != null ? money(row.total, currency) : "—"}</strong></div>`).join("") : `<div class="r-empty">Nenhum item informado</div>`;
  const compactType = /orçamento/i.test(type) ? "ORÇAMENTO" : "PROPOSTA COMERCIAL";
  return `<main class="receipt printable-mode" data-mode="receipt">
    <div class="r-head"><img src="${esc(issuer.logo_url || defaultLogo())}" alt="${esc(issuerName)}"><h1>${esc(issuerName)}</h1>${issuer.slogan ? `<p>${esc(issuer.slogan)}</p>` : ""}${issuer.tax_id ? `<span>CNPJ/CPF: ${esc(issuer.tax_id)}</span>` : ""}${issuer.phone ? `<span>${esc(issuer.phone)}</span>` : ""}${issuer.website ? `<span>${esc(issuer.website.replace(/^https?:\/\//, ""))}</span>` : ""}${issuer.city_label ? `<span>${esc(issuer.city_label)}</span>` : ""}</div>
    <div class="r-rule"></div><div class="r-title"><b>${compactType}</b><span>Nº ${esc(number || "—")}</span><span>Data: ${esc(new Date().toLocaleDateString("pt-BR"))}</span><span>Validade: ${esc(validity)}</span></div><div class="r-rule dashed"></div>
    <div class="r-block"><b>CLIENTE</b><span>${esc(client)}</span></div><div class="r-rule dashed"></div>
    <div class="r-block"><b>${esc(title || compactType)}</b>${subtitle ? `<span>${esc(subtitle)}</span>` : ""}</div><div class="r-rule dashed"></div>
    <div class="r-items">${rowHtml}</div><div class="r-rule"></div>
    <div class="r-total"><b>TOTAL</b><strong>${total == null ? "—" : money(total, currency)}</strong></div><div class="r-rule"></div>
    <div class="r-meta"><span><b>Pgto:</b> ${esc(payment)}</span>${notes ? `<span><b>Obs.:</b> ${esc(notes)}</span>` : ""}</div>
    <div class="r-contact"><b>Fale conosco pelo WhatsApp</b>${issuer.phone ? `<span>${esc(issuer.phone)}</span>` : ""}${issuer.website ? `<span>${esc(issuer.website.replace(/^https?:\/\//, ""))}</span>` : ""}</div>
    <div class="r-rule"></div><div class="r-foot"><b>Obrigado pela preferência!</b><span>DOCUMENTO NÃO FISCAL</span><small>Este documento não substitui nota fiscal.</small></div>
  </main>`;
}

function renderContract({ number, title, recipient, rows, total, notes, issuer, sections, responsible, signature, issued, currency = "BRL" }) {
  const issuerName = issuer.legal_name || "ATR Studio";
  const client = recipient.find((item) => /cliente/i.test(item?.label || ""))?.value || "CLIENTE";
  const commercialTerms = (sections.find((section) => /pagamento/i.test(section?.title || "")) || sections.find((section) => /condiç/i.test(section?.title || "")))?.content || "Conforme proposta comercial aprovada pelas partes.";
  const scope = rows.length ? rows.map((row, index) => `${index + 1}. ${row.description} — ${row.quantity ?? 1} x ${row.unit != null ? money(row.unit, currency) : "valor conforme proposta"}`).join("\n") : title || "Serviços conforme proposta comercial.";
  const signatureImage = safeSignature(signature?.image || signature?.signature_data);
  return `<main class="contract printable-mode" data-mode="contract">
    <header class="c-head"><img src="${esc(issuer.logo_url || defaultLogo())}" alt="${esc(issuerName)}"><div><b>CONTRATO DE PRESTAÇÃO DE SERVIÇOS</b><span>Nº ${esc(number || "—")}</span></div></header>
    <p class="c-intro">Pelo presente instrumento particular, <b>${esc(issuerName)}</b>, doravante CONTRATADA, e <b>${esc(client)}</b>, doravante CONTRATANTE, ajustam as condições abaixo.</p>
    <section><h2>1. OBJETO</h2><p>${esc(title || "Prestação de serviços conforme proposta comercial vinculada.")}</p></section>
    <section><h2>2. ESCOPO</h2><p>${esc(scope).replace(/\n/g, "<br>")}</p></section>
    <section><h2>3. VALOR E PAGAMENTO</h2><p>Valor comercial: <b>${total == null ? "conforme proposta" : money(total, currency)}</b>.<br>${esc(commercialTerms).replace(/\n/g, "<br>")}</p></section>
    <section><h2>4. PRAZO E EXECUÇÃO</h2><p>A execução seguirá o cronograma, prazos e condições definidos na proposta comercial e nos registros operacionais vinculados ao projeto.</p></section>
    <section><h2>5. RESPONSABILIDADES</h2><p>A CONTRATADA executará o escopo contratado com diligência técnica. A CONTRATANTE fornecerá informações, acessos, materiais e aprovações necessárias dentro dos prazos acordados.</p></section>
    <section><h2>6. CONFIDENCIALIDADE, DADOS E PROPRIEDADE</h2><p>As partes comprometem-se a proteger informações confidenciais e dados pessoais tratados durante a execução. Direitos de uso, propriedade intelectual e cessões observarão o escopo e a quitação previstos na proposta.</p></section>
    <section><h2>7. RESCISÃO E ALTERAÇÕES</h2><p>Alterações de escopo, valores ou prazos deverão ser registradas por escrito. Rescisões seguirão as condições comerciais acordadas e os serviços efetivamente executados até a data de encerramento.</p></section>
    ${notes ? `<section><h2>8. OBSERVAÇÕES</h2><p>${esc(notes).replace(/\n/g, "<br>")}</p></section>` : ""}
    <section><h2>ACEITE</h2><p>Este documento é gerado a partir da proposta comercial nº ${esc(number || "—")} e deve ser revisado pelas partes antes da assinatura definitiva.</p></section>
    ${signature ? `<div class="c-sign-card">${signatureImage ? `<img src="${signatureImage}" alt="Assinatura">` : ""}<div><b>${esc(signature.signer_name || client)}</b><span>${esc(signature.signer_tax_id || "")}</span><span>Assinado em ${esc(signature.signed_at ? new Date(signature.signed_at).toLocaleString("pt-BR") : issued)}</span></div></div>` : ""}
    <div class="c-signatures"><div><span>${esc(responsible || issuerName)}</span><b>CONTRATADA</b></div><div><span>${esc(signature?.signer_name || client)}</span><b>CONTRATANTE</b></div></div>
    <footer>${esc(issuer.website || "atrstudio.com.br")} · ${esc(issuer.phone || "")} · Documento gerado pelo ATR SAAS</footer>
  </main>`;
}

export function printAtrDocument({ type = "DOCUMENTO", number = "", title = "", company = "ATR Studio", subtitle = "", recipient = [], rows = [], sections = [], total = null, notes = "", responsible = "", issuer = {}, signature = null, images = [], initialMode = "a4", autoPrint = false, currency = "BRL" }) {
  const popup = window.open("", "_blank", "width=960,height=760");
  if (!popup || !popup.document) throw new Error("O navegador bloqueou a janela do documento. Habilite pop-ups deste site.");
  try { popup.opener = null; } catch (_) {}
  const primary = safeColor(issuer.primary_color);
  const logoUrl = issuer.logo_url || defaultLogo();
  const recipientHtml = recipient.filter((item) => item?.value).map((item) => `<div><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong></div>`).join("");
  const rowsHtml = rows.length ? `<table><thead><tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Unitário</th><th class="num">Total</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${esc(row.description)}</td><td class="num">${esc(row.quantity ?? "1")}</td><td class="num">${row.unit != null ? money(row.unit, currency) : "—"}</td><td class="num">${row.total != null ? money(row.total, currency) : "—"}</td></tr>`).join("")}</tbody></table>` : "";
  const sectionsHtml = sections.map((section) => `<section><h2>${esc(section.title)}</h2><div class="section-body">${esc(section.content).replace(/\n/g, "<br>")}</div></section>`).join("");
  const totalHtml = total == null ? "" : `<div class="grand-total"><span>VALOR TOTAL</span><strong>${money(total, currency)}</strong></div>`;
  const notesHtml = notes ? `<section><h2>Observações</h2><div class="section-body">${esc(notes).replace(/\n/g, "<br>")}</div></section>` : "";
  const issuerName = issuer.legal_name || company;
  const issuerBits = [issuer.tax_id, issuer.phone, issuer.email, issuer.website?.replace(/^https?:\/\//, ""), [issuer.address?.street, issuer.address?.number, issuer.address?.district, issuer.address?.city, issuer.address?.state, issuer.address?.zip].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const issued = new Date().toLocaleString("pt-BR");
  const footerText = issuer.footer || "Documento digital emitido pelo ATR SAAS";
  const logo = `<div class="brand"><img src="${esc(logoUrl)}" alt="${esc(issuerName)}" /><div><strong>${esc(issuerName)}</strong><span>${esc(issuer.slogan || "Documento empresarial")}</span></div></div>`;
  const signatureImage = safeSignature(signature?.image || signature?.signature_data);
  const witnesses = [signature?.witness_1_name ? `${signature.witness_1_name}${signature.witness_1_tax_id ? ` · ${signature.witness_1_tax_id}` : ""}` : "", signature?.witness_2_name ? `${signature.witness_2_name}${signature.witness_2_tax_id ? ` · ${signature.witness_2_tax_id}` : ""}` : ""].filter(Boolean);
  const signatureHtml = signature ? `<section class="digital-signature"><h2>Assinatura digital</h2><div class="signature-card">${signatureImage ? `<img src="${signatureImage}" alt="Assinatura digital" />` : ""}<div><strong>${esc(signature.signer_name || "Cliente")}</strong><span>${esc(signature.signer_tax_id || "")}</span><span>Assinado em ${esc(signature.signed_at ? new Date(signature.signed_at).toLocaleString("pt-BR") : issued)}</span>${witnesses.length ? `<span>Testemunhas: ${esc(witnesses.join(" · "))}</span>` : ""}</div></div></section>` : "";
  const imagesHtml = Array.isArray(images) && images.length ? `<section class="proposal-images"><h2>Imagens anexadas</h2><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${images.filter(i=>/^https:\/\//i.test(i.url||"")).map(i=>`<figure style="margin:0;break-inside:avoid"><img src="${esc(i.url)}" alt="${esc(i.filename||"Imagem da proposta")}" style="width:100%;max-height:360px;object-fit:contain"/><figcaption style="font-size:11px">${esc(i.filename||"Imagem")}</figcaption></figure>`).join("")}</div></section>` : "";
  const receiptProposal = renderReceipt({ type:"PROPOSTA COMERCIAL", number, title, subtitle, recipient, rows, total, notes, issuer:{...issuer,legal_name:issuerName}, currency, sections });
  const receiptBudget = renderReceipt({ type:"ORÇAMENTO", number, title, subtitle:"Orçamento comercial", recipient, rows, total, notes, issuer:{...issuer,legal_name:issuerName}, currency, sections });
  const contract = renderContract({ number, title, recipient, rows, total, notes, issuer:{...issuer,legal_name:issuerName}, currency, sections, responsible, signature, issued });

  popup.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(type)} ${esc(number)}</title><style>
  :root{--brand:${primary};--ink:#070908;--muted:#65706a;--line:#dde4e0;--soft:#f5f8f6}@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:var(--ink);font-family:Arial,Helvetica,sans-serif;background:#eef1ef}.page,.contract{width:210mm;min-height:297mm;margin:72px auto 20px;background:#fff;padding:15mm;box-shadow:0 10px 30px rgba(5,7,6,.08)}
  .top{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;border-bottom:2px solid var(--brand);padding-bottom:16px}.brand{display:flex;align-items:center;gap:12px}.brand img{width:152px;height:58px;object-fit:contain;object-position:left center;background:#000;border-radius:3px}.brand strong{display:block;font-size:11px;letter-spacing:.03em}.brand span{display:block;margin-top:3px;color:var(--muted);font-size:7px;letter-spacing:.1em;text-transform:uppercase}.doc{text-align:right}.doc .type{font-size:10px;font-weight:700;letter-spacing:.12em;color:var(--brand)}.doc h1{margin:4px 0 0;font-size:22px}.doc p{margin:3px 0 0;color:var(--muted);font-size:9px}
  .issuer{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid var(--line);font-size:9px;color:var(--muted)}.issuer strong{color:var(--ink)}.recipient{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:16px}.recipient div{border:1px solid var(--line);border-radius:7px;padding:9px 10px}.recipient span{display:block;color:var(--muted);font-size:8px;text-transform:uppercase;letter-spacing:.08em}.recipient strong{display:block;margin-top:3px;font-size:11px}
  .summary{margin:18px 0 12px}.summary h2{margin:0;font-size:16px}.summary p{margin:4px 0 0;color:var(--muted);font-size:10px}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:10px}th{background:var(--soft);text-align:left;color:#46504b;font-size:8px;text-transform:uppercase;letter-spacing:.06em}th,td{border-bottom:1px solid var(--line);padding:9px}.num{text-align:right;font-variant-numeric:tabular-nums}section{margin-top:18px}section h2{margin:0 0 6px;color:#35413b;font-size:9px;text-transform:uppercase;letter-spacing:.08em}.section-body{border:1px solid var(--line);border-radius:7px;padding:11px;font-size:10px;line-height:1.55}.grand-total{margin:16px 0 0 auto;width:250px;display:flex;justify-content:space-between;align-items:center;border-radius:8px;background:var(--ink);color:#fff;padding:12px 14px;border-left:5px solid var(--brand)}.grand-total span{font-size:8px;font-weight:700;letter-spacing:.08em}.grand-total strong{font-size:15px}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:42px}.signature{padding-top:9px;border-top:1px solid #9ba49f;text-align:center;font-size:9px;color:var(--muted)}.signature-card{display:flex;align-items:center;gap:16px;border:1px solid var(--line);border-left:4px solid var(--brand);border-radius:8px;padding:12px;background:var(--soft)}.signature-card img{width:170px;height:70px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:6px}.signature-card strong,.signature-card span{display:block}.signature-card strong{font-size:11px}.signature-card span{margin-top:3px;color:var(--muted);font-size:8px}.footer{margin-top:34px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:16px;color:#77827c;font-size:7px}
  .toolbar{position:fixed;z-index:20;left:50%;top:12px;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;padding:7px;border:1px solid #d8dedb;border-radius:10px;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.12)}.toolbar button{border:1px solid #d8dedb;border-radius:7px;background:#fff;padding:8px 10px;font-size:11px;font-weight:700;cursor:pointer}.toolbar button.primary{border-color:var(--brand);background:var(--brand);color:#031208}.printable-mode{display:none}.printable-mode.active{display:block}
  .receipt{width:80mm;min-height:120mm;margin:72px auto 20px;background:#fff;padding:5mm 4mm;box-shadow:0 8px 25px rgba(0,0,0,.08);font-family:"Courier New",monospace;font-size:10px;color:#000}.r-head{text-align:center}.r-head img{display:block;width:42mm;height:18mm;margin:0 auto 2mm;object-fit:contain;background:#000}.r-head h1{margin:1mm 0;font-size:14px;letter-spacing:1px}.r-head p{margin:0 0 1.5mm;font-size:9px;text-transform:uppercase}.r-head span,.r-title span,.r-block span,.r-meta span,.r-contact span,.r-foot span,.r-foot small{display:block}.r-rule{border-top:1px solid #000;margin:2.5mm 0}.r-rule.dashed{border-top-style:dashed}.r-title{text-align:center;line-height:1.45}.r-title b{display:block;font-size:12px}.r-block{line-height:1.45}.r-block b{display:block}.r-items{display:grid;gap:2.5mm}.r-item{display:flex;align-items:flex-end;justify-content:space-between;gap:3mm}.r-item div{min-width:0}.r-item b,.r-item span{display:block}.r-item b{font-size:10px}.r-item span{font-size:9px}.r-item strong{white-space:nowrap}.r-empty{text-align:center;color:#555}.r-total{display:flex;justify-content:space-between;font-size:14px}.r-meta{display:grid;gap:1.2mm;line-height:1.35}.r-contact{text-align:center;margin:4mm 0;line-height:1.45}.r-foot{text-align:center;display:grid;gap:1mm}.r-foot span{font-weight:700}.r-foot small{font-size:8px}
  .contract{font-family:Arial,Helvetica,sans-serif}.c-head{display:flex;align-items:center;justify-content:space-between;gap:20px;border-bottom:2px solid var(--brand);padding-bottom:12px}.c-head img{width:145px;height:52px;object-fit:contain;background:#000}.c-head div{text-align:right}.c-head b,.c-head span{display:block}.c-head b{font-size:13px}.c-head span{margin-top:4px;font-size:10px;color:var(--muted)}.c-intro{margin:24px 0;font-size:11px;line-height:1.7;text-align:justify}.contract section{margin-top:16px}.contract section h2{font-size:10px;color:#111}.contract section p{margin:5px 0 0;font-size:10.5px;line-height:1.65;text-align:justify}.c-signatures{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:55px}.c-signatures div{border-top:1px solid #444;padding-top:7px;text-align:center}.c-signatures span,.c-signatures b{display:block;font-size:9px}.c-signatures b{margin-top:3px;color:var(--muted)}.c-sign-card{display:flex;align-items:center;gap:14px;margin-top:22px;padding:12px;border:1px solid var(--line);border-left:4px solid var(--brand)}.c-sign-card img{width:150px;height:60px;object-fit:contain}.c-sign-card span,.c-sign-card b{display:block;font-size:9px}.contract footer{margin-top:35px;border-top:1px solid var(--line);padding-top:9px;text-align:center;font-size:8px;color:var(--muted)}
  @media print{body{background:#fff}.toolbar{display:none}.printable-mode.active{margin:0;box-shadow:none}.page.active,.contract.active{width:auto;min-height:0;padding:0}.receipt.active{width:72mm;padding:0}.receipt.active~*{display:none}thead{display:table-header-group}tr,.signature-card,.digital-signature,.signatures,.c-sign-card,.c-signatures,.grand-total,.footer{break-inside:avoid;page-break-inside:avoid}section h2{break-after:avoid;page-break-after:avoid}p,.section-body{orphans:3;widows:3}.num{white-space:nowrap}}
  </style></head><body><div class="toolbar"><button data-show="a4">Proposta completa</button><button data-show="receipt-proposal">Cupom proposta</button><button data-show="receipt-budget">Orçamento</button><button data-show="contract">Contrato</button><button class="primary" onclick="window.print()">Salvar / imprimir PDF</button></div>
  <main class="page printable-mode active" data-mode="a4"><div class="top">${logo}<div class="doc"><div class="type">${esc(type)}</div><h1>${esc(number ? `#${number}` : title || type)}</h1><p>Emitido em ${esc(issued)}</p></div></div><div class="issuer"><div><strong>${esc(issuerName)}</strong>${subtitle ? ` · ${esc(subtitle)}` : ""}${issuerBits ? `<br>${esc(issuerBits)}` : ""}</div><div>ATR SAAS</div></div>${recipientHtml ? `<div class="recipient">${recipientHtml}</div>` : ""}<div class="summary"><h2>${esc(title || type)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>${rowsHtml}${totalHtml}${imagesHtml}${sectionsHtml}${notesHtml}${signatureHtml}<div class="signatures"><div class="signature">${esc(responsible || "Responsável")}</div><div class="signature">${signature ? esc(signature.signer_name || "Cliente") : "Cliente / aceite"}</div></div><div class="footer"><span>${esc(footerText)}</span><span>${esc(type)} ${esc(number)}</span></div></main>
  <div data-wrap="receipt-proposal">${receiptProposal.replace("</main>",imagesHtml+"</main>")}</div><div data-wrap="receipt-budget">${receiptBudget.replace("</main>",imagesHtml+"</main>")}</div>${contract.replace("</main>",imagesHtml+"</main>")}
  <script>function showDocumentMode(mode){document.querySelectorAll('.printable-mode').forEach(function(el){el.classList.remove('active')});if(mode==='receipt-proposal'){var p=document.querySelector('[data-wrap="receipt-proposal"] .receipt');if(p)p.classList.add('active')}else if(mode==='receipt-budget'){var b=document.querySelector('[data-wrap="receipt-budget"] .receipt');if(b)b.classList.add('active')}else{var el=document.querySelector('[data-mode="'+mode+'"]');if(el)el.classList.add('active');else{var fallback=document.querySelector('[data-mode="a4"]');if(fallback)fallback.classList.add('active')}}}document.querySelectorAll('[data-show]').forEach(function(btn){btn.addEventListener('click',function(){showDocumentMode(btn.getAttribute('data-show'))})});showDocumentMode('${initialMode}');</script></body></html>`);
  popup.document.close(); popup.focus();
  if (autoPrint) window.setTimeout(() => { try { popup.print(); } catch (_) {} }, 450);
}

const isAtrStudioIssuer = (issuer) => /atr\s*studio/i.test(String(issuer?.legal_name || ""));

export function printAtrServiceReport({
  title = "Relatório de Gestão",
  client = "Cliente",
  period = "",
  objective = "",
  summary = "",
  deliveries = [],
  metrics = [],
  sections = [],
  notes = "",
  issuer = {},
  responsible = "ATR Studio",
  autoPrint = false,
}) {
  if (!isAtrStudioIssuer(issuer)) throw new Error("O modelo de relatório timbrado é exclusivo da ATR Studio.");
  const popup = window.open("", "_blank", "width=980,height=780");
  if (!popup) throw new Error("Permita pop-ups para gerar o relatório.");
  const primary = safeColor(issuer.primary_color || "#00C853");
  const issuerName = issuer.legal_name || "ATR Studio";
  const issued = new Date().toLocaleString("pt-BR");
  const logoUrl = issuer.logo_url || defaultLogo();
  const deliveryRows = deliveries.length ? deliveries.map((item) => `<tr><td>${esc(item.activity || item.service || "Atividade")} </td><td>${esc(item.result || item.delivery || "-")} </td><td>${esc(item.status || "Concluído")} </td></tr>`).join("") : `<tr><td colspan="3" class="empty">Nenhuma entrega informada.</td></tr>`;
  const metricCards = metrics.filter((item) => item?.label || item?.value).map((item) => `<div class="metric"><span>${esc(item.label || "Indicador")} </span><strong>${esc(item.value || "-")} </strong></div>`).join("");
  const sectionHtml = sections.filter((section) => section?.title || section?.content).map((section, index) => `<section><h2>${index + 4}. ${esc(section.title || "Detalhamento")} </h2><div class="copy">${esc(section.content || "").replace(/\n/g, "<br>")} </div></section>`).join("");
  const issuerBits = [issuer.phone, issuer.email, issuer.website?.replace(/^https?:\/\//, ""), issuer.city_label].filter(Boolean).join(" · ");
  const footerText = issuer.footer || "Estratégia · Design · Resultados · atrstudio.com.br";

  popup.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${esc(client)} </title><style>
  :root{--brand:${primary};--ink:#090d0b;--muted:#5f6964;--line:#d9dfdc;--soft:#f4f7f5}@page{size:A4;margin:13mm 14mm 16mm}*{box-sizing:border-box}body{margin:0;background:#e9eeeb;color:var(--ink);font-family:Arial,Helvetica,sans-serif}.toolbar{position:fixed;z-index:10;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:8px;padding:8px;border:1px solid var(--line);border-radius:10px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.12)}button{border:0;border-radius:7px;background:var(--brand);padding:9px 14px;font-weight:800;cursor:pointer}.report{width:210mm;min-height:297mm;margin:68px auto 24px;background:#fff;padding:14mm 15mm 17mm;box-shadow:0 12px 34px rgba(0,0,0,.09)}header{display:flex;align-items:center;justify-content:space-between;gap:24px;border-bottom:3px solid var(--brand);padding-bottom:12px}header img{width:145px;height:52px;object-fit:contain;object-position:left center;background:#050806;border-radius:4px}header .meta{text-align:right}header .meta b{display:block;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--brand)}header .meta span{display:block;margin-top:4px;font-size:8px;color:var(--muted)}.hero{padding:27px 0 20px}.eyebrow{font-size:9px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--brand)}h1{max-width:150mm;margin:7px 0 8px;font-size:27px;line-height:1.08}.hero p{margin:0;color:var(--muted);font-size:11px}.identity{display:grid;grid-template-columns:1.2fr .8fr;gap:8px;margin-top:14px}.identity div,.metric{border:1px solid var(--line);border-radius:8px;padding:10px 12px}.identity span,.metric span{display:block;font-size:7.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}.identity strong,.metric strong{display:block;margin-top:4px;font-size:11px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0}.metric{border-top:3px solid var(--brand)}section{margin-top:19px;break-inside:avoid}section h2{margin:0 0 7px;font-size:14px}.copy{font-size:10.5px;line-height:1.58;color:#202723}table{width:100%;border-collapse:collapse;margin-top:9px;font-size:9.5px}th{background:#2b2f2d;color:#fff;text-align:left;font-size:8px;letter-spacing:.05em;text-transform:uppercase}th,td{border:1px solid var(--line);padding:8px 9px;vertical-align:top}tbody tr:nth-child(even){background:var(--soft)}.empty{text-align:center;color:var(--muted)}.notes{border-left:4px solid var(--brand);background:var(--soft);padding:11px 12px}.sign{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:38px}.sign div{border-top:1px solid #69716d;padding-top:7px;text-align:center;font-size:8px;color:var(--muted)}footer{margin-top:30px;border-top:1px solid var(--line);padding-top:9px;display:flex;justify-content:space-between;gap:20px;font-size:7px;color:var(--muted)}@media print{body{background:#fff}.toolbar{display:none}.report{width:auto;min-height:auto;margin:0;padding:0;box-shadow:none}header img{print-color-adjust:exact}.metric,th,.notes{print-color-adjust:exact}}
  </style></head><body><div class="toolbar"><button onclick="window.print()">Salvar / imprimir PDF</button></div><main class="report"><header><img src="${esc(logoUrl)}" alt="${esc(issuerName)}"><div class="meta"><b>Relatório timbrado ATR Studio</b><span>Emitido em ${esc(issued)}</span>${issuerBits ? `<span>${esc(issuerBits)}</span>` : ""}</div></header><div class="hero"><div class="eyebrow">Relatório de gestão e serviços</div><h1>${esc(title)}</h1><p>${esc(client)} · ${esc(period || "Período não informado")}</p><div class="identity"><div><span>Cliente</span><strong>${esc(client)}</strong></div><div><span>Período</span><strong>${esc(period || "-")}</strong></div></div></div>${metricCards ? `<div class="metrics">${metricCards}</div>` : ""}<section><h2>1. Objetivo</h2><div class="copy">${esc(objective || "Consolidar as atividades, entregas, resultados e próximos passos do período.").replace(/\n/g, "<br>")}</div></section><section><h2>2. Entregas realizadas</h2><table><thead><tr><th>Serviço / atividade</th><th>Entrega / resultado</th><th>Status</th></tr></thead><tbody>${deliveryRows}</tbody></table></section><section><h2>3. Resumo executivo</h2><div class="copy">${esc(summary || "Relatório consolidado com base nas informações registradas no ATR SAAS.").replace(/\n/g, "<br>")}</div></section>${sectionHtml}${notes ? `<section><h2>Observações</h2><div class="notes copy">${esc(notes).replace(/\n/g, "<br>")}</div></section>` : ""}<div class="sign"><div>${esc(responsible || issuerName)}<br>Responsável ATR Studio</div><div>${esc(client)}<br>Cliente / ciência</div></div><footer><span>${esc(footerText)}</span><span>${esc(client)} · ${esc(period || issued)}</span></footer></main></body></html>`);
  popup.document.close();
  popup.focus();
  if (autoPrint) window.setTimeout(() => { try { popup.print(); } catch (_) {} }, 450);
}
