import {useRef} from "react";
import {Paperclip, FileText, ArrowUpRight} from "lucide-react";

export default function GuestCommercialTerms({terms, files=[], upload, uploading, onFiles}) {
  const fileInput = useRef(null);
  const money = cents => new Intl.NumberFormat("pt-PT", {style:"currency", currency:terms.currency}).format(cents / 100);
  const card = "rounded-xl border border-white/10 bg-white/[.025] p-5 sm:p-6";
  const title = "mb-4 text-sm font-bold uppercase tracking-wide text-emerald-300";
  const documents = files.filter(file => file.product_slot == null);
  return <section className="rounded-2xl border border-white/10 bg-[#10151b] p-5 shadow-[0_12px_50px_rgba(0,0,0,.16)] sm:p-7">
    <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div><p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-emerald-400">Serviços adicionais</p><h2 className="text-xl font-bold sm:text-2xl">{terms.title}{terms.payment_status==="paid"&&<span className="ml-3 inline-flex rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 align-middle text-xs font-bold text-emerald-300">PAGO</span>}</h2></div>
      <button type="button" onClick={()=>fileInput.current?.click()} disabled={uploading} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-[#06110b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:opacity-50"><Paperclip size={17}/>{uploading?"A enviar arquivo…":"Incluir arquivos"}</button>
      <input ref={fileInput} aria-label="Incluir arquivo nas condições comerciais" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt" disabled={uploading} onChange={upload} className="sr-only"/>
    </header>
    <div className="mb-6 grid gap-3 sm:grid-cols-3">{[["Investimento total",terms.total_cents],["Pagamento recebido",terms.received_cents],["Saldo a liquidar",terms.balance_cents]].map(([label,amount])=><div key={label} className="rounded-xl border border-emerald-400/20 bg-emerald-500/5 p-5"><p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums text-emerald-300">{money(amount)}</p></div>)}</div>
    <div className="grid gap-5 xl:grid-cols-2">
      <article className={card}><h3 className={title}>01 — Investimento contratado</h3><dl className="divide-y divide-white/10">{terms.services.map(([label,amount])=><div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm"><dt className="min-w-0 flex-1 text-slate-300">{label}</dt><dd className="font-semibold tabular-nums">{amount==null?"Incluído":money(amount)}</dd></div>)}</dl></article>
      <article className={card}><h3 className={title}>02 — Calendário de pagamentos</h3><div className="space-y-3">{terms.installments.map(payment=><div key={payment.label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/5 p-4"><div><p className="text-sm font-semibold">{payment.label}</p><p className="mt-1 text-xs text-slate-400">{payment.date}</p></div><p className="text-lg font-bold tabular-nums">{money(payment.amount_cents)}{payment.status==="paid"&&<span className="ml-3 inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 align-middle text-xs font-bold text-emerald-300">PAGO</span>}</p></div>)}</div></article>
      <article className={card}><h3 className={title}>03 — Benefícios contratados</h3><ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">{terms.benefits.map(item=><li key={item}>{item}</li>)}</ul></article>
      <article className={card}><h3 className={title}>04 — Prazos de execução</h3><dl className="space-y-4 text-sm">{terms.deadlines.map(([label,value])=><div key={label}><dt className="text-slate-400">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>)}</dl><p className="mt-5 border-t border-white/10 pt-4 text-xs leading-6 text-slate-400">{terms.external_validation}</p></article>
      <article className={card}><h3 className={title}>05 — Serviços não incluídos</h3><ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">{terms.exclusions.map(item=><li key={item}>{item}</li>)}</ul></article>
      <article className={card}><h3 className={title}>06 — Condições gerais</h3><div className="space-y-3 text-sm leading-6 text-slate-300">{terms.conditions.map(item=><p key={item}>{item}</p>)}</div></article>
    </div>
    <section className="mt-6 rounded-xl border border-white/10 p-5" aria-label="Arquivos do projeto">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold">Arquivos do projeto</h3><button type="button" onClick={onFiles} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">Gerir arquivos <ArrowUpRight size={15}/></button></div>
      <p className="mt-2 text-xs leading-6 text-slate-400">Inclua documentos, comprovativos e materiais. PDF, JPG, PNG, WEBP ou TXT até 5 MB por arquivo. Os documentos também ficam disponíveis na seção Arquivos.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{documents.map(file=>file.url?<a key={file.id} href={file.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-3 text-xs hover:border-emerald-400/40"><FileText size={16} className="shrink-0 text-emerald-400"/><span className="truncate">{file.filename}</span><ArrowUpRight size={14} className="ml-auto shrink-0"/></a>:<p key={file.id} className="text-xs text-slate-400">{file.filename} — atualize para visualizar</p>)}</div>
      {!documents.length&&<p className="mt-4 text-sm text-slate-500">Ainda não existem documentos enviados.</p>}
    </section>
    <footer className="mt-6 border-t border-white/10 pt-5 text-xs leading-6 text-slate-400"><p className="font-bold text-white">ATR STUDIO</p><p>Desenvolvimento Digital e Soluções Tecnológicas</p><a href="https://www.atrstudio.com.br" target="_blank" rel="noopener noreferrer" className="text-emerald-300">www.atrstudio.com.br</a></footer>
  </section>;
}
