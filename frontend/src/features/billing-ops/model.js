const billingStates = {
  trial:["Em teste","neutral"], active:["Ativa","ok"], pending:["Pagamento pendente","wait"],
  past_due:["Em atraso","wait"], overdue:["Em atraso","wait"], cancelled:["Cancelada","neutral"],
  canceled:["Cancelada","neutral"], suspended:["Suspensa","danger"], expired:["Expirada","neutral"],
};
export const billingState = value => Object.hasOwn(billingStates,value)?billingStates[value]:value?["Status não reconhecido","neutral"]:["Sem assinatura","neutral"];

const webhookStates = {
  pending:["Na fila","wait"], received:["Recebido","neutral"], processing:["Processando","wait"],
  processed:["Processado","ok"], failed:["Falhou","danger"], rejected:["Rejeitado","danger"],
};
export const webhookState = value => Object.hasOwn(webhookStates,value)?webhookStates[value]:["Sem status conhecido","neutral"];

export const canRetryWebhook = row => row?.status==="failed";
const token = x => String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function selectWebhooks(rows,{query="",provider="",status=""}={}) {
  const term=token(query);
  return rows.filter(row=>(!provider||row.provider===provider)&&(!status||row.status===status)&&
    (!term||token([row.provider,row.event_key,row.external_id,webhookState(row.status)[0]].join(" ")).includes(term)));
}
export const displayDate = value => value&&Number.isFinite(Date.parse(value))?
  new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(value)):"—";
