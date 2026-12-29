// A presentation-only selector. Existing backend scopes and route guards are unchanged.
const symbol=search=>new URLSearchParams(search||"").get("secao");
export function operationScreen(search,hash,canGoogle,ownAtr){
 if(hash==="#central-aquisicao")return canGoogle?"aquisicao":"geral";
 const s=symbol(search);
 if(["desempenho","pendencias","acompanhamento","aplicativos","areas"].includes(s))return s;
 if(["google","aquisicao"].includes(s)&&canGoogle)return s;
 if(s==="visitantes"&&canGoogle&&ownAtr)return s;
 return "geral";
}
export function adminScreen(search,hash,canManage){
 if(hash==="#command-center")return "command";
 const s=symbol(search);
 if(["empresas","usuarios","acessos","ia","resumo"].includes(s))return s;
 if(canManage&&["infraestrutura","expansao","agencia"].includes(s))return s;
 return "empresas";
}
export const screenLabels={desempenho:"Desempenho executivo",google:"Google Analytics e Search Console",aquisicao:"Central de aquisição",visitantes:"Visitantes ao vivo",pendencias:"Pendências",acompanhamento:"Acompanhamento",aplicativos:"Aplicativos",areas:"Resumo por área",infraestrutura:"Hospedagem e projetos",expansao:"Plano de expansão ATR",agencia:"Gestão da Agência",empresas:"Empresas",usuarios:"Usuários",acessos:"Acessos multiempresa",ia:"Uso administrativo de IA",resumo:"Indicadores da plataforma",command:"Command Center"};
