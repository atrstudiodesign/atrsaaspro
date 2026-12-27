import {FX_CURRENCIES,displayPrice} from "@/lib/fx-rates.mjs";
import {FX_DISCLOSURE,INTERNATIONAL_DISCLOSURE} from "@/lib/commercial-pricing.mjs";
export function CurrencyChoices({currency,onChange}) {
 return <div role="group" aria-label="Moeda para estimativa" className="flex flex-wrap items-center gap-1">{FX_CURRENCIES.map(code=><button type="button" key={code} aria-pressed={currency===code} onClick={()=>onChange(code)} className={`rounded-md border px-3 py-2 text-xs font-semibold ${currency===code?"border-primary bg-primary/10":"border-current/20"}`}>{code}</button>)}</div>;
}
export function CurrencyEvidence({currency,quote,status,locale="pt-BR"}) {
 if(currency==="BRL")return <p className="mt-2 text-xs opacity-75">Moeda de origem: BRL (real brasileiro).</p>;
 return <div data-testid="currency-evidence" className="mt-2 text-xs leading-5 opacity-80">
 {quote?<><p>Estimativa · {quote.source} · {quote.asOf.split("-").reverse().join("/")} · 1 BRL = {quote.rates[currency].toLocaleString(locale,{maximumFractionDigits:6})} {currency}.</p><a href={quote.sourceUrl} target="_blank" rel="noreferrer" className="underline">Boletim original BCB</a></>:<p role="status">{status==="loading"?"Consultando cotação…":"Cotação indisponível. Exibindo apenas o preço de origem em BRL."}</p>}
 <p>{FX_DISCLOSURE}</p></div>;
}
export function PortfolioCurrencyReference({quote,status}) {
 return <section aria-label="Conversão cambial de referência" className="rounded-xl border border-border bg-card p-4">
 <h3 className="font-semibold">Câmbio de referência · não é receita nem cobrança</h3>
 <p className="mt-1 text-xs text-muted-foreground">Não converte saldo de clientes, mensalidade contratada ou valores já conciliados de nenhum ativo.</p>
 <div className="mt-3 grid gap-3 sm:grid-cols-4">{FX_CURRENCIES.map(code=><article key={code} className="rounded-md border border-border p-3"><p className="text-xs">{code} por R$ 100,00</p><strong className="text-lg">{displayPrice(100,code,quote)||"—"}</strong></article>)}</div>
 <CurrencyEvidence currency="EUR" quote={quote} status={status}/>
 <p className="mt-2 text-xs text-muted-foreground">{INTERNATIONAL_DISCLOSURE}</p></section>;
}
