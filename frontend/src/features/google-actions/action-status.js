export function discoveryOutcome(result) {
  if(!result?.connected||result.requires_reconnect) return {phase:"error",message:result?.message||"Reconecte sua Conta Google para buscar propriedades."};
  const supported=["search_console","analytics"].map(k=>result.sources?.[k]);
  const good=supported.filter(x=>x?.status==="ok");
  const count=good.reduce((sum,source)=>sum+(source.properties?.length||0),0);
  if(!good.length) return {phase:"error",message:"O Google não retornou propriedades consultáveis. Confira as autorizações."};
  return {phase:good.length<supported.length?"partial":"success",message:count?`${count} propriedade(s) encontrada(s). Selecione as que deseja usar.`:"A consulta terminou, mas não retornou propriedades para esta conta."};
}
export function queueOutcome(result) {
  return result?.status==="success"
    ?{phase:"success",message:result.message||"A fila de hoje foi concluída."}
    :{phase:"error",message:result?.message||"A execução não confirmou sucesso. Confira o histórico da fila."};
}
