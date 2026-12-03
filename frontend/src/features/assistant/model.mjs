export function attentionCounts(briefing){
 const counts=briefing?.attention?.counts;
 const pick=key=>Number.isInteger(counts?.[key])&&counts[key]>=0?counts[key]:null;
 return [["P0",pick("P0")],["P1",pick("P1")],["P2",pick("P2")]];
}

export function replaceOptimistic(messages,optimistic,answer){
 return messages.filter(item=>item.id!==optimistic.id&&item.id!==answer.id).concat(optimistic,answer);
}

export function briefDate(value){
 if(!value)return "";
 const date=new Date(value);
 return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR"):"";
}
