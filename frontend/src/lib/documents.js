const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));

const money = (value) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";

const logo = `
  <div class="brand">
    <svg viewBox="0 0 56 56" aria-hidden="true">
      <rect x="3" y="3" width="50" height="50" rx="14" fill="#0052FF"/>
      <path d="M16 36 27.8 15h5.3L44 36h-6.7l-2.1-4.5H25.1L22.8 36H16Zm11.7-10h5.1l-2.5-5.7-2.6 5.7Z" fill="#fff"/>
    </svg>
    <div><strong>ATR STUDIO</strong><span>Design · Tecnologia · Operações</span></div>
  </div>`;

export function formatDocumentMoney(value) { return money(value); }
export function formatDocumentDate(value) { return date(value); }

export function printAtrDocument({
  type = "DOCUMENTO",
  number = "",
  title = "",
  company = "ATR Studio",
  subtitle = "",
  recipient = [],
  rows = [],
  sections = [],
  total = null,
  notes = "",
  responsible = "",
}) {
  const popup = window.open("", "_blank", "noopener,noreferrer,width=960,height=760");
  if (!popup) throw new Error("Permita pop-ups para gerar o documento.");

  const recipientHtml = recipient.filter((item) => item?.value).map((item) => `<div><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong></div>`).join("");
  const rowsHtml = rows.length ? `<table><thead><tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Unitário</th><th class="num">Total</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${esc(row.description)}</td><td class="num">${esc(row.quantity ?? "1")}</td><td class="num">${row.unit != null ? money(row.unit) : "—"}</td><td class="num">${row.total != null ? money(row.total) : "—"}</td></tr>`).join("")}</tbody></table>` : "";
  const sectionsHtml = sections.map((section) => `<section><h2>${esc(section.title)}</h2><div class="section-body">${esc(section.content).replace(/\n/g, "<br>")}</div></section>`).join("");
  const totalHtml = total == null ? "" : `<div class="grand-total"><span>VALOR TOTAL</span><strong>${money(total)}</strong></div>`;
  const notesHtml = notes ? `<section><h2>Observações</h2><div class="section-body">${esc(notes).replace(/\n/g, "<br>")}</div></section>` : "";
  const issued = new Date().toLocaleString("pt-BR");

  popup.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(type)} ${esc(number)}</title><style>
    @page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#0f172a;font-family:Arial,Helvetica,sans-serif;background:#eef2f7}.page{width:210mm;min-height:297mm;margin:20px auto;background:#fff;padding:15mm;box-shadow:0 10px 30px rgba(15,23,42,.08)}
    .top{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;border-bottom:2px solid #0052ff;padding-bottom:16px}.brand{display:flex;align-items:center;gap:10px}.brand svg{width:38px;height:38px}.brand strong{display:block;font-size:15px;letter-spacing:.04em}.brand span{display:block;margin-top:2px;color:#64748b;font-size:8px;letter-spacing:.08em;text-transform:uppercase}.doc{text-align:right}.doc .type{font-size:10px;font-weight:700;letter-spacing:.12em;color:#0052ff}.doc h1{margin:4px 0 0;font-size:22px}.doc p{margin:3px 0 0;color:#64748b;font-size:9px}
    .issuer{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid #e2e8f0;font-size:9px;color:#64748b}.issuer strong{color:#0f172a}.recipient{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:16px}.recipient div{border:1px solid #e2e8f0;border-radius:7px;padding:9px 10px}.recipient span{display:block;color:#64748b;font-size:8px;text-transform:uppercase;letter-spacing:.08em}.recipient strong{display:block;margin-top:3px;font-size:11px}
    .summary{margin:18px 0 12px}.summary h2{margin:0;font-size:16px}.summary p{margin:4px 0 0;color:#64748b;font-size:10px}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:10px}th{background:#f8fafc;text-align:left;color:#475569;font-size:8px;text-transform:uppercase;letter-spacing:.06em}th,td{border-bottom:1px solid #e2e8f0;padding:9px}.num{text-align:right;font-variant-numeric:tabular-nums}section{margin-top:18px}section h2{margin:0 0 6px;color:#334155;font-size:9px;text-transform:uppercase;letter-spacing:.08em}.section-body{border:1px solid #e2e8f0;border-radius:7px;padding:11px;font-size:10px;line-height:1.55}.grand-total{margin:16px 0 0 auto;width:250px;display:flex;justify-content:space-between;align-items:center;border-radius:8px;background:#0052ff;color:white;padding:12px 14px}.grand-total span{font-size:8px;font-weight:700;letter-spacing:.08em}.grand-total strong{font-size:15px}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:42px}.signature{padding-top:9px;border-top:1px solid #94a3b8;text-align:center;font-size:9px;color:#64748b}.footer{margin-top:34px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;color:#94a3b8;font-size:7px}.no-print{position:fixed;right:22px;bottom:22px;border:0;border-radius:8px;background:#0052ff;color:#fff;padding:11px 15px;font-weight:700;cursor:pointer}
    @media print{body{background:#fff}.page{width:auto;min-height:auto;margin:0;padding:0;box-shadow:none}.no-print{display:none}}
  </style></head><body><main class="page"><div class="top">${logo}<div class="doc"><div class="type">${esc(type)}</div><h1>${esc(number ? `#${number}` : title || type)}</h1><p>Emitido em ${esc(issued)}</p></div></div><div class="issuer"><div><strong>${esc(company)}</strong>${subtitle ? ` · ${esc(subtitle)}` : ""}</div><div>Documento emitido pelo ATR SAAS</div></div>${recipientHtml ? `<div class="recipient">${recipientHtml}</div>` : ""}<div class="summary"><h2>${esc(title || type)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>${rowsHtml}${sectionsHtml}${totalHtml}${notesHtml}<div class="signatures"><div class="signature">${esc(responsible || "Responsável")}</div><div class="signature">Cliente / aceite</div></div><div class="footer"><span>ATR Studio · Documento digital</span><span>${esc(type)} ${esc(number)}</span></div></main><button class="no-print" onclick="window.print()">Salvar / imprimir PDF</button></body></html>`);
  popup.document.close();
  popup.focus();
}
