import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reportOwnerAllowed } from "../supabase/functions/private-growth-report-api/policy.mjs";
import { parseGrowthPlan, growthCsv } from "../frontend/src/features/super-admin/growth-plan.mjs";

test("only the confirmed owner with current Super Admin status and main tenant is allowed",()=>{
  const user={id:"owner-id",email:"tramposshop@gmail.com",email_confirmed_at:"2020-01-01"};
  const profile={id:user.id,email:user.email,is_super_admin:true,tenant_id:"principal",active_tenant_id:"principal"};
  assert.equal(reportOwnerAllowed(user,profile),true);
  for(const change of [{email:"other@example.test"},{id:"other"},{email_confirmed_at:null},{is_anonymous:true},{banned_until:"2099-01-01"}]){
    assert.equal(reportOwnerAllowed({...user,...change},profile),false);
  }
  for(const change of [{id:"other"},{email:"other@example.test"},{is_super_admin:false},{active_tenant_id:"another"}]){
    assert.equal(reportOwnerAllowed(user,{...profile,...change}),false);
  }
});

test("the server authorizes before selecting the record and pins it to the session owner",()=>{
  const entry=readFileSync(new URL("../supabase/functions/private-growth-report-api/index.ts",import.meta.url),"utf8");
  assert(entry.indexOf("await admin.auth.getUser(token)")<entry.indexOf('admin.from("profiles")'));
  assert(entry.indexOf("!reportOwnerAllowed(auth.user,profile)")<entry.indexOf('admin.from("private_growth_reports")'));
  assert.match(entry,/\.eq\("owner_id",auth\.user\.id\)\.eq\("report_key","atr-growth"\)/);
  assert.match(entry,/"Cache-Control":"private, no-store"/);
  const page=readFileSync(new URL("../frontend/src/pages/SuperAdmin.jsx",import.meta.url),"utf8");
  assert.match(page,/canManageVercel&&<PrivateGrowthPanel/);
});

test("markets preserve currencies and sourced values, CSV exports only the chosen selection",()=>{
  const fixture=`### 4.1 Lisboa
| # | Produto | Nicho | Ângulo | Preço | Canal |
|---|---|---|---|---|---|
| 1 | **Oferta** | Comércio | Início | €19 | Canal A |

### 4.2 Angola
| # | Produto | Nicho | Ângulo | Preço | Canal |
|---|---|---|---|---|---|
| 1 | =texto | Comércio | Início | Kz 200 | Canal B |

### 5.3 Temas
- **Lisboa (25% do conteúdo):** texto
- **Angola (10%):** texto
`;
  const plan=parseGrowthPlan(fixture);
  assert.equal(plan.regions[0].allocation,null);
  assert.equal(plan.regions[1].allocation,25);
  assert.equal(plan.regions[1].rows[0].price,"€19");
  const csv=growthCsv([plan.regions[2]]);
  assert.match(csv,/"AOA"/);
  assert.match(csv,/"'=texto"/);
  assert.doesNotMatch(csv,/€19/);
  assert.equal(parseGrowthPlan("# Incompleto"),null);
});

test("comparison preserves legitimate zeroes, real ranges and missing-value distinctions",async()=>{
  const {readComparison,comparisonCsv,sourceSections}=await import("../frontend/src/features/super-admin/growth-plan.mjs");
  const c={id:"monthly",region:"br",title:"Oferta mensal",unit:"R$/mês",rows:[{label:"Plano grátis",value:0},{label:"=Rótulo",min:10,max:20}]};
  const model=readComparison({version:1,charts:[c,{...c,id:"invalid",rows:[{label:"Sem preço"}]}],decisions:[],visualText:"# Gráfico\nTexto"});
  assert.equal(model.charts.length,1);
  assert.match(comparisonCsv(model.charts[0]),/"Plano grátis";"0";"";"";/);
  assert.match(comparisonCsv(model.charts[0]),/"'=Rótulo";"";"10";"20"/);
  assert.deepEqual(sourceSections(model.visualText),[{title:"Gráfico",lines:["Texto"]}]);
  assert.equal(readComparison({version:1,charts:[],decisions:[]}),null);
});

test("source documents are inert and comparison remains behind the owner endpoint",()=>{
  const A=readFileSync(new URL("../frontend/src/features/super-admin/GrowthComparison.jsx",import.meta.url),"utf8");
  const B=readFileSync(new URL("../supabase/functions/private-growth-report-api/index.ts",import.meta.url),"utf8");
  assert.doesNotMatch(A,/dangerouslySetInnerHTML|<iframe|eval\(/);
  assert.match(B,/\.select\("research_day,markdown,comparison"\)\.eq\("owner_id",auth\.user\.id\)/);
});
