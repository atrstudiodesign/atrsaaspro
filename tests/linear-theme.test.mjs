import test from "node:test";
import assert from "node:assert/strict";
import {moduleTone,routeTone} from "../frontend/src/features/premium-workspace/linear-theme.mjs";
test("todos os tons solicitados têm associação independente de permissões",()=>{
 const list={clientes:"#2DD4BF",crm:"#5B8CFF",projetos:"#A78BFA",financeiro:"#34D399",seo:"#F472B6","cacador-leads":"#FBBF24",engajar:"#22D3EE","social-studio":"#FB7185",atendimento:"#FB923C","relatorios-servicos":"#818CF8",equipe:"#94A3B8",integracoes:"#4ADE80","conta-google":"#4285F4","gestao-agencia":"#EAB308"};
 for(const [route,color] of Object.entries(list))assert.equal(routeTone("/app/"+route),color);
 assert.equal(routeTone("/app/super-admin","#command-center"),moduleTone("command-center"));
 assert.equal(routeTone("/app"),moduleTone("overview"));
});
