import test from "node:test";
import assert from "node:assert/strict";
import {quote,forecast,proposalSeed,scenarioOffset} from "../frontend/src/features/agency-pilot/model.mjs";
test("precificação arredonda e recusa premissas ausentes ou inválidas",()=>{
 const params={hours:3,hourCost:100,thirdParty:90,allocated:0,fee:5,margin:30};
 assert.equal(quote(params).price,600);
 assert.equal(quote(params).profit,180);
 assert.equal(quote({...params,margin:95}),null);
 assert.equal(quote({...params,allocated:""}),null);
});
test("pipeline separa moedas e não presume BRL em valores legados",()=>{
 const rows=[{id:1,currency:"BRL",stage:"proposta",value:600,expected_close:"2027-01-10"},{id:2,currency:"EUR",stage:"venda",value:990,expected_close:"2027-01-12"},{id:3,stage:"lead",value:40,expected_close:"2027-01-12"}];
 const r=forecast(rows,{1:{probability:50},3:{probability:30}});
 assert.deepEqual(r.cells,[{month:"2027-01",currency:"BRL",forecastCents:30000,wonCents:0},{month:"2027-01",currency:"EUR",forecastCents:0,wonCents:99000}]);
 assert.deepEqual(r.excluded,[3]);
 assert.equal(forecast(rows,{1:{probability:50}},15).cells[0].forecastCents,39000);
});
test("proposta tem um ciclo, duas parcelas e só campos comerciais",()=>{
 const row={id:"op",title:"Serviço"},client={id:"client",name:"Cliente"};
 const input={currency:"EUR",price:990,cycle:"monthly",installments:2,margin:30,cost:390};
 const seed=proposalSeed(row,client,input);
 assert.equal(seed.item.unit_price/seed.form.installments,495);
 assert.equal(seed.form.currency,"EUR");
 assert.equal(seed.form.opportunity_id,"op");
 assert.equal(JSON.stringify(seed).includes("margin"),false);
 assert.equal(JSON.stringify(seed).includes("received"),false);
 assert.equal(proposalSeed(row,client,{...input,currency:""}),null);
});
test("premissas de cenário são editáveis sem misturar previsto e ganho",()=>{
 const rows=[{id:"open",currency:"BRL",stage:"proposta",value:600,expected_close:"2027-01-10"},{id:"won",currency:"BRL",stage:"venda",value:100,expected_close:"2027-01-10"}];
 const definitions={open:{probability:50}};
 assert.equal(scenarioOffset("conservative","-25"),-25);
 assert.equal(scenarioOffset("optimistic","30"),30);
 assert.equal(scenarioOffset("conservative","25"),null);
 assert.equal(scenarioOffset("optimistic",""),null);
 assert.equal(scenarioOffset("optimistic","1.5"),null);
 assert.equal(scenarioOffset("base","99"),0);
 const change=forecast(rows,definitions,scenarioOffset("optimistic","30")).cells[0];
 assert.equal(change.forecastCents,48000);
 assert.equal(change.wonCents,10000);
 assert.equal(forecast(rows,definitions,scenarioOffset("optimistic","100")).cells[0].forecastCents,60000);
 assert.equal(definitions.open.probability,50);
});