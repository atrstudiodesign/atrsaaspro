const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
const money = (value) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";
const defaultLogo = () => `${window.location.origin}/atrstudio-logo.png`;
const safeColor = (value) => /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value) : "#00C853";
const safeSignature = (value) => /^data:image\/(png|jpeg);base64,/i.test(String(value || "")) ? String(value) : "";

export function formatDocumentMoney(value) { return money(value); }
export function formatDocumentDate(value) { return date(value); }

export function documentIssuerFromUser(user) {
  const tenant = user?.tenant || {};
  const brand = tenant.brand || {};
  const settings = tenant.settings || {};
  return {
    legal_name: tenant.legal_name || tenant.name || user?.tenant_name || "ATR Studio",
    tax_id: tenant.tax_id || "",
    phone: tenant.phone || "",
    email: tenant.email || "",
    address: tenant.address || {},
    logo_url: brand.logo_url || defaultLogo(),
    primary_color: brand.primary_color || "#00C853",
    footer: settings.document_footer || "",
  };
}

export function printAtrDocument({ type = "DOCUMENTO", number = "", title = "", company = "ATR Studio", subtitle = "", recipient = [], rows = [], sections = [], total = null, notes = "", responsible = "", issuer = {}, signature = null }) {
  const popup = window.open("", "_blank", "noopener,noreferrer,width=960,height=760");
  if (!popup) throw new Error("Permita pop-ups para gerar o documento.");
  const primary = safeColor(issuer.primary_color);
  const logoUrl = issuer.logo_url || defaultLogo();
  const recipientHtml = recipient.filter((item) => item?.value).map((item) => `<div><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong></div>`).join("");
  const rowsHtml = rows.length ? `<table><thead><tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Unitário</th><th class="num">Total</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${esc(row.description)}</td><td class="num">${esc(row.quantity ?? "1")}</td><td class="num">${row.unit != null ? money(row.unit) : "—"}</td><td class="num">${row.total != null ? money(row.total) : "—"}</td></tr>`).join("")}</tbody></table>` : "";
  const sectionsHtml = sections.map((section) => `<section><h2>${esc(section.title)}</h2><div class="section-body">${esc(section.content).replace(/\n/g, "<br>")}</div></section>`).join("");
  const totalHtml = total == null ? "" : `<div class="grand-total"><span>VALOR TOTAL</span><strong>${money(total)}</strong></div>`;
  const notesHtml = notes ? `<section><h2>Observações</h2><div class="section-body">${esc(notes).replace(/\n/g, "<br>")}</div></section>` : "";
  const issuerName = issuer.legal_name || company;
  const issuerBits = [issuer.tax_id, issuer.phone, issuer.email, [issuer.address?.street, issuer.address?.number, issuer.address?.district, issuer.address?.city, issuer.address?.state, issuer.address?.zip].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const issued = new Date().toLocaleString("pt-BR");
  const footerText = issuer.footer || "Documento digital emitido pelo ATR SAAS";
  const logo = `<div class="brand"><img src="${esc(logoUrl)}" alt="${esc(issuerName)}" /><div><strong>${esc(issuerName)}</strong><span>Documento empresarial</span></div></div>`;
  const signatureImage = safeSignature(signature?.image || signature?.signature_data);
  const witnesses = [
    signature?.witness_1_name ? `${signature.witness_1_name}${signature.witness_1_tax_id ? ` · ${signature.witness_1_tax_id}` : ""}` : "",
    signature?.witness_2_name ? `${signature.witness_2_name}${signature.witness_2_tax_id ? ` · ${signature.witness_2_tax_id}` : ""}` : "",
  ].filter(Boolean);
  const signatureHtml = signature ? `<section class="digital-signature"><h2>Assinatura digital</h2><div class="signature-card">${signatureImage ? `<img src="${signatureImage}" alt="Assinatura digital" />` : ""}<div><strong>${esc(signature.signer_name || "Cliente")}</strong><span>${esc(signature.signer_tax_id || "")}</span><span>Assinado em ${esc(signature.signed_at ? new Date(signature.signed_at).toLocaleString("pt-BR") : issued)}</span>${witnesses.length ? `<span>Testemunhas: ${esc(witnesses.join(" · "))}</span>` : ""}</div></div></section>` : "";

  popup.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(type)} ${esc(number)}</title><style>
  :root{--brand:${primary};--ink:#070908;--muted:#65706a;--line:#dde4e0;--soft:#f5f8f6}@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:var(--ink);font-family:Arial,Helvetica,sans-serif;background:#eef1ef}.page{width:210mm;min-height:297mm;margin:20px auto;background:#fff;padding:15mm;box-shadow:0 10px 30px rgba(5,7,6,.08)}
  .top{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;border-bottom:2px solid var(--brand);padding-bottom:16px}.brand{display:flex;align-items:center;gap:12px}.brand img{width:152px;height:58px;object-fit:contain;object-position:left center;background:#000;border-radius:3px}.brand strong{display:block;font-size:11px;letter-spacing:.03em}.brand span{display:block;margin-top:3px;color:var(--muted);font-size:7px;letter-spacing:.1em;text-transform:uppercase}.doc{text-align:right}.doc .type{font-size:10px;font-weight:700;letter-spacing:.12em;color:var(--brand)}.doc h1{margin:4px 0 0;font-size:22px}.doc p{margin:3px 0 0;color:var(--muted);font-size:9px}
  .issuer{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid var(--line);font-size:9px;color:var(--muted)}.issuer strong{color:var(--ink)}.recipient{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:16px}.recipient div{border:1px solid var(--line);border-radius:7px;padding:9px 10px}.recipient span{display:block;color:var(--muted);font-size:8px;text-transform:uppercase;letter-spacing:.08em}.recipient strong{display:block;margin-top:3px;font-size:11px}
  .summary{margin:18px 0 12px}.summary h2{margin:0;font-size:16px}.summary p{margin:4px 0 0;color:var(--muted);font-size:10px}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:10px}th{background:var(--soft);text-align:left;color:#46504b;font-size:8px;text-transform:uppercase;letter-spacing:.06em}th,td{border-bottom:1px solid var(--line);padding:9px}.num{text-align:right;font-variant-numeric:tabular-nums}section{margin-top:18px}section h2{margin:0 0 6px;color:#35413b;font-size:9px;text-transform:uppercase;letter-spacing:.08em}.section-body{border:1px solid var(--line);border-radius:7px;padding:11px;font-size:10px;line-height:1.55}.grand-total{margin:16px 0 0 auto;width:250px;display:flex;justify-content:space-between;align-items:center;border-radius:8px;background:var(--ink);color:#fff;padding:12px 14px;border-left:5px solid var(--brand)}.grand-total span{font-size:8px;font-weight:700;letter-spacing:.08em}.grand-total strong{font-size:15px}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:42px}.signature{padding-top:9px;border-top:1px solid #9ba49f;text-align:center;font-size:9px;color:var(--muted)}.signature-card{display:flex;align-items:center;gap:16px;border:1px solid var(--line);border-left:4px solid var(--brand);border-radius:8px;padding:12px;background:var(--soft)}.signature-card img{width:170px;height:70px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:6px}.signature-card strong,.signature-card span{display:block}.signature-card strong{font-size:11px}.signature-card span{margin-top:3px;color:var(--muted);font-size:8px}.footer{margin-top:34px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:16px;color:#77827c;font-size:7px}.no-print{position:fixed;right:22px;bottom:22px;border:0;border-radius:8px;background:var(--brand);color:#031208;padding:11px 15px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(0,200,83,.2)}
  @media print{body{background:#fff}.page{width:auto;min-height:auto;margin:0;padding:0;box-shadow:none}.no-print{display:none}}
  </style></head><body><main class="page"><div class="top">${logo}<div class="doc"><div class="type">${esc(type)}</div><h1>${esc(number ? `#${number}` : title || type)}</h1><p>Emitido em ${esc(issued)}</p></div></div><div class="issuer"><div><strong>${esc(issuerName)}</strong>${subtitle ? ` · ${esc(subtitle)}` : ""}${issuerBits ? `<br>${esc(issuerBits)}` : ""}</div><div>ATR SAAS</div></div>${recipientHtml ? `<div class="recipient">${recipientHtml}</div>` : ""}<div class="summary"><h2>${esc(title || type)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>${rowsHtml}${sectionsHtml}${totalHtml}${notesHtml}${signatureHtml}<div class="signatures"><div class="signature">${esc(responsible || "Responsável")}</div><div class="signature">${signature ? esc(signature.signer_name || "Cliente") : "Cliente / aceite"}</div></div><div class="footer"><span>${esc(footerText)}</span><span>${esc(type)} ${esc(number)}</span></div></main><button class="no-print" onclick="window.print()">Salvar / imprimir PDF</button></body></html>`);
  popup.document.close(); popup.focus();
}
