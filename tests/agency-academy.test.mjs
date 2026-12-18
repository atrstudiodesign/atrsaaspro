import test from "node:test";
import assert from "node:assert/strict";
import {compareCreative,courseForPillar,courseCSV,COURSES} from "../frontend/src/features/agency-academy/model.mjs";

const a={channel:"Meta",objective:"Venda",audience:"Prospecting",placement:"Feed",event:"Compra",from:"2027-01-01",to:"2027-01-07",hook:"Pergunta",angle:"Qualidade",pacing:"Rápido",format:"Vídeo",views:10000,conversions:200};
const b={...a,hook:"Prova",conversions:400};
test("sinal e empate sob mesmas condições",()=>{
 assert.equal(compareCreative(a,b).lead,"B");
 assert.equal(compareCreative(a,{...b,conversions:201}).lead,null);
});
test("recusa volume, contexto, contagem e fatores inválidos",()=>{
 assert.equal(compareCreative(a,{...b,views:900}).status,"insufficient");
 assert.equal(compareCreative(a,{...b,placement:"Stories"}).status,"incomparable");
 assert.equal(compareCreative(a,{...b,conversions:11000}).status,"invalid");
 assert.equal(compareCreative(a,{...b,pacing:"Lento"}).status,"multiple");
 assert.equal(compareCreative({...a,from:"2027-02-30"},b).status,"missing");
});
test("Academia atende todos os pilares e exporta planilha",()=>{
 for(const p of ["Comercial","Marketing","Operação","Financeiro","Pessoas","Retenção"])assert.ok(courseForPillar(p));
 assert.match(courseCSV(COURSES[0]),/Empresa;Segmento;Sinal e fonte/);
});