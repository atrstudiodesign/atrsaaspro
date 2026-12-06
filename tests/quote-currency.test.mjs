import test from "node:test";
import assert from "node:assert/strict";
import {parseAmount,parseRate,quoteRows,quoteAmount} from "../frontend/src/features/super-admin/quote-currency.mjs";

test("real, euro and kwanza compare with supplied rates; missing is not zero",()=>{
 const rows=quoteRows("EUR","100,00",{BRL:"6,12",AOA:"1001.128433",USD:""});
 assert.deepEqual(rows.map(({code,cents})=>[code,cents]),[["EUR",10000n],["BRL",61200n],["AOA",10011284n],["USD",null]]);
 assert.equal(quoteAmount(rows[2].cents,"AOA"),"Kz 100.112,84");
 assert.equal(quoteAmount(null,"USD"),"—");
});
test("decimal inputs and half-cent rounding have exact rules",()=>{
 assert.equal(parseAmount("1.000,50"),null);assert.equal(parseRate("-2"),null);
 assert.equal(parseRate("1e1"),null);
 assert.equal(quoteRows("BRL","0,01",{EUR:"0,5"})[1].cents,1n);
 assert.equal(quoteRows("BRL","1",{EUR:"0"})[1].cents,null);
 assert.deepEqual(quoteRows("BRL","0",{EUR:"1"}),[]);
});
