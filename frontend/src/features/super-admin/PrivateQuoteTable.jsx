import { useEffect, useState } from "react";
import { Clipboard, RotateCcw } from "lucide-react";
import { currencies, parseAmount, parseRate, quoteAmount, quoteRows } from "./quote-currency.mjs";

const names={BRL:"Real brasileiro",EUR:"Euro",AOA:"Kwanza angolano",USD:"Dólar americano"};
const field="min-h-10 w-full rounded-md border border-border bg-background px-3";
const button="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary disabled:opacity-50";
export default function PrivateQuoteTable(){
  const [base,setBase]=useState("BRL"),[amount,setAmount]=useState(""),[rates,setRates]=useState({});
  const [source,setSource]=useState(""),[valid,setValid]=useState(""),[feedback,setFeedback]=useState("");
  const [refresh,setRefresh]=useState(0),[quoteError,setQuoteError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    const load=async()=>{
      try{
        const response=await fetch("https://open.er-api.com/v6/latest/"+base,{signal:controller.signal,cache:"no-store"});
        if(!response.ok)throw new Error("provider");
        const data=await response.json(),timestamp=Number(data.time_last_update_unix)*1000;
        if(data.result!=="success"||data.base_code!==base||!Number.isFinite(timestamp)||timestamp<=0||timestamp>Date.now()+60000||Date.now()-timestamp>48*3600000)throw new Error("invalid");
        const next={};
        for(const code of currencies.filter(x=>x!==base)){
          const rate=data.rates?.[code];
          if(typeof rate==="number"&&Number.isFinite(rate)&&rate>0)next[code]=rate.toFixed(8).replace(/0+$/,"").replace(/\.$/,"");
        }
        if(!controller.signal.aborted){setRates(next);setSource("ExchangeRate-API · "+new Date(timestamp).toLocaleString("pt-BR"));setQuoteError(Object.keys(next).length===3?"":"Algumas moedas estão indisponíveis.");}
      }catch{if(!controller.signal.aborted){setRates({});setSource("");setQuoteError("Cotação indisponível. Tente atualizar.");}}
    };
    void load();const timer=setInterval(load,60000);
    return()=>{clearInterval(timer);controller.abort();};
  },[base,refresh]);
  const rows=quoteRows(base,amount,rates);
  const converted=rows.filter(row=>row.code!==base&&row.cents!==null);
  const text=rows.length?`Cotação de referência ATR\nBase: ${quoteAmount(rows[0].cents,base)} (${base})\n${converted.map(row=>`${row.code}: ${quoteAmount(row.cents,row.code)} | 1 ${base} = ${rates[row.code]} ${row.code}`).join("\n")}${source.trim()?"\nFonte: "+source.trim():""}${valid?"\nVálida até: "+valid.split("-").reverse().join("/"):""}\nConversão indicativa; confirme moeda, taxa e valor final antes do pagamento.`:"";
  const copy=async()=>{
    try {await navigator.clipboard.writeText(text);setFeedback("Cotação copiada.");}
    catch {setFeedback("Não foi possível copiar. O texto pode ser selecionado abaixo.");}
  };
  const reset=()=>{setAmount("");setRates({});setSource("");setValid("");setFeedback("");setBase("BRL");};
  return <section className="grid gap-4" aria-label="Tabela de conversão para fechamento">
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="font-semibold">Tabela de conversão para fechamento</h3>
      <p className="text-sm text-muted-foreground">Cotação indicativa automática, atualizada pelo provedor diariamente. Confirme a taxa efetiva com o banco. A tabela não altera propostas, contratos ou cobranças.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Moeda da proposta<select className={field} value={base} onChange={e=>{setBase(e.target.value);setRates({});setSource("");setValid("");setFeedback("");}}>{currencies.map(code=><option key={code} value={code}>{code} · {names[code]}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Valor da proposta<input className={field} inputMode="decimal" placeholder="1000,00" maxLength={15} value={amount} onChange={e=>{setFeedback("");setAmount(e.target.value);}} aria-invalid={!!amount&&!(parseAmount(amount)>BigInt(0))}/></label>
        <label className="grid gap-1 text-sm">Fonte da taxa (opcional)<input className={field} value={source} placeholder="Banco ou plataforma" maxLength={120} readOnly/></label>
        <label className="grid gap-1 text-sm">Válida até (opcional)<input className={field} type="date" value={valid} onChange={e=>{setValid(e.target.value);setFeedback("");}}/></label>
      </div>
    </div>
    <p className="text-sm text-muted-foreground">Cotação de <strong>1 {base}</strong> em cada moeda de destino. {quoteError}</p>
    <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Conversões">
      {[base,...currencies.filter(code=>code!==base)].map(code=>{
        const result=rows.find(row=>row.code===code),rate=rates[code]??"";
        const invalid=!!rate&&!(parseRate(rate)>BigInt(0));
        return <div className="rounded-lg border border-border bg-card p-4" key={code}><span className="font-semibold">{code} · {names[code]}</span>
          {code===base?<p className="mt-1 text-sm text-muted-foreground">Valor original</p>:<label className="mt-1 grid gap-1 text-sm">1 {base} em {code}<input className={field} inputMode="decimal" maxLength={17} value={rate} readOnly placeholder="Indisponível" aria-invalid={invalid}/>{invalid&&<span className="text-destructive">Use uma taxa positiva válida.</span>}</label>}
          <strong className="mt-2 block text-lg tabular-nums">{quoteAmount(result?.cents??null,code)}</strong>
        </div>;
      })}
    </div>
    <div className="flex flex-wrap gap-2">
      <button className={button} type="button" disabled={!converted.length} onClick={copy}><Clipboard size={16} aria-hidden="true"/> Copiar cotação</button>
      <button className={button} type="button" onClick={()=>{setRates({});setSource("");setRefresh(x=>x+1);}}>Atualizar cotação</button>
      <button className={button} type="button" onClick={reset}><RotateCcw size={16} aria-hidden="true"/> Limpar</button>
    </div>
    <p role="status" className="text-sm">{feedback}</p>
    {converted.length>0&&<label className="grid gap-1 text-sm">Prévia para enviar ao cliente<textarea className={field+" p-3"} rows={7} readOnly value={text}/></label>}
  </section>;
}
