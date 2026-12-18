import {test} from "node:test";
import assert from "node:assert/strict";
import {clientEconomics,monthlyDre,marketing,ote} from "../frontend/src/features/agency-finance/model.mjs";
const seed={currency:"EUR",month:"2026-12"};
test("CAC zero clientes é indefinido, estorno deduz uma vez e zero é valor explícito",()=>{
 const input={...seed,client:"teste",acquisition:300,customers:0,revenue:990,refunds:40,direct:300,allocated:0};
 assert.deepEqual(clientEconomics(input),{cac:null,net:950,profit:650,margin:650/950});
 assert.equal(clientEconomics({...input,customers:3}).cac,100);
 assert.equal(clientEconomics({...input,allocated:""}).net,null);
 assert.equal(clientEconomics({...input,currency:""}),null);
});
test("DRE separa orçamento de realizado, sem tratar falta como zero",()=>{
 const input={...seed,budgetRevenue:900,budgetRefunds:0,budgetCosts:100,budgetExpenses:100,actualRevenue:990,actualRefunds:90,actualCosts:200,actualExpenses:100};
 assert.deepEqual(monthlyDre(input),{budget:{net:900,cost:100,expense:100,profit:700},actual:{net:900,cost:200,expense:100,profit:600},delta:-100});
 assert.equal(monthlyDre({...input,actualRevenue:""}).actual,null);
});
test("Marketing separa ROAS, CAC e contribuição; zero mídia ou vendas não divide por zero",()=>{
 const input={...seed,media:500,extra:100,ticket:100,leads:100,conversion:20,newShare:50,margin:40};
 assert.deepEqual(marketing(input),{sales:20,newCustomers:10,revenue:2000,roas:4,cac:60,contribution:200});
 assert.equal(marketing({...input,media:0}).roas,null);
 assert.equal(marketing({...input,conversion:0}).cac,null);
 assert.equal(marketing({...input,conversion:120}),null);
});
test("OTE usa taxa marginal distinta abaixo, na meta e acima",()=>{
 const input={...seed,fixed:500,target:1000,attained:500,below:5,at:10,above:20};
 assert.deepEqual(ote(input),{goal:560,simulated:525,variable:25,achievement:0.5});
 assert.equal(ote({...input,attained:1000}).simulated,560);
 assert.equal(ote({...input,attained:1250}).simulated,610);
 assert.equal(ote({...input,target:0}),null);
});
