import { collectedLabel, periodLabel, dayLabel, orderedDaily } from "./model";
import { freshness } from "../google-actions/sync-health.mjs";

export default function SourceStamp({feed,source,property,actual,requested,collectedAt,note,windowLabel}) {
  const range=actual??feed?.coverage;
  const wanted=requested??feed?.requested;
  const time=collectedAt??feed?.snap?.synced_at;
  const scope=property??feed?.property;
  const name=source??feed?.name;
  const lastDay=orderedDaily(feed?.metric?.daily).at(-1)?.date;
  return <div className="mt-2 text-[11px] leading-relaxed text-muted-foreground break-words" data-testid="source-stamp">
    <p>Fonte: {name||"Não confirmada"}{scope&&<> · {scope}</>}</p>
    {wanted&&<p>Filtro: {periodLabel(wanted)}</p>}
    <p>Janela disponível: {windowLabel||periodLabel(range)}</p>
    <p>Coleta: {collectedLabel(time)}</p>
    {time&&freshness(time)==="stale"&&!/atrasad/i.test(note||"")&&<p className="font-semibold text-amber-600 dark:text-amber-300">Atenção: coleta há mais de 36h.</p>}
    {time&&freshness(time)==="unconfirmed"&&<p className="font-semibold text-amber-600 dark:text-amber-300">Horário de coleta não confirmado.</p>}
    {feed?.metric?.daily?.length>0&&<p>{feed.metric.daily.length} dias com série reportada. Último dia reportado: {dayLabel(lastDay)}.</p>}
    {note&&<p>{note}</p>}
  </div>;
}
