import assert from "node:assert/strict";
import test from "node:test";
import {agendaToday,calendarDay,buildAgenda,agendaSelection,agendaGroups,offsetDay} from "../frontend/src/features/agenda/model.mjs";
const today="2026-12-03";
const events=buildAgenda({
 tarefa:[{id:"a",title:"Tarefa aberta",due_date:"2026-12-03T22:00:00Z"},{id:"b",status:"done",due_date:"2026-12-03"},{id:"bad",due_date:"2026-02-30"}],
 projeto:[{title:"Projeto",end_date:"2026-12-10"}],
 financeiro:[{description:"Conta atrasada",due_date:"2026-12-01",kind:"receber",amount:null},{id:"z",status:"pago",due_date:today}],
 proposta:[{title:"Proposta",valid_until:"2026-12-13"},{archived_at:"2026-10-01",valid_until:today}],
 comercial:[{title:"Oportunidade",expected_close:"2026-12-03",value:0},{stage:"perdido",expected_close:today}],
},v=>"R$ "+v);
test("business day rollover and invalid calendar dates",()=>{
 assert.equal(agendaToday(new Date("2026-12-03T01:00:00Z")),"2026-12-02");
 assert.equal(offsetDay("2026-12-31",1),"2027-01-01");
 assert.equal(calendarDay("2026-02-30"),"");
});
test("calendar excludes closed records and does not invent missing money",()=>{
 assert.equal(events.length,5);
 assert.equal(events[0].detail,"Receber");
 assert.match(events.find(row=>row.type==="comercial").detail,/R\$ 0/);
});
test("period filters week inclusively and groups events by day",()=>{
 const week=agendaSelection(events,today,"week");
 assert.deepEqual(agendaGroups(week).map(([date,rows])=>[date,rows.length]),[[today,2],["2026-12-10",1]]);
 assert.equal(agendaSelection(events,today,"late").length,1);
 assert.equal(agendaSelection(events,today,"month").length,4);
});
