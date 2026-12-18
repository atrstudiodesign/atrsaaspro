import {assertEquals} from "jsr:@std/assert@1.0.19";
import {auditModelInput,chooseAuditAction} from "./model.mjs";
const counts={NO_CLOSE_DATE:17,NO_LINKED_CLIENT:7,NO_POSITIVE_VALUE:0};
Deno.test("provider receives exclusively severity bands for current issue codes",async()=>{
 let reserved=false;
 const r=await chooseAuditAction({
  counts,
  reserve:async()=>{reserved=true;return true},
  generate:async(input)=>{
   assertEquals(reserved,true);
   assertEquals(input,[{code:"NO_CLOSE_DATE",severity:"ALTA"},{code:"NO_LINKED_CLIENT",severity:"MEDIA"}]);
   return {code:"NO_CLOSE_DATE"};
  }
 });
 assertEquals(r.status,200);
 assertEquals(r.action.code,"NO_CLOSE_DATE");
 assertEquals(typeof r.action.title,"string");
});
Deno.test("malformed or unconfirmed aggregates do not cause disclosure or paid activity",async()=>{
 assertEquals(auditModelInput({...counts,contacts:"SANITIZED_FIXTURE"}),null);
 assertEquals(auditModelInput({...counts,NO_CLOSE_DATE:-1}),null);
 assertEquals(auditModelInput({...counts,NO_CLOSE_DATE:"17"}),null);
 let calls=0;
 const reserve=async()=>{calls++;return true},generate=async()=>{calls++;return null};
 assertEquals(await chooseAuditAction({counts:null,reserve,generate}),{status:503,action:null});
 assertEquals(await chooseAuditAction({counts:{NO_CLOSE_DATE:0,NO_LINKED_CLIENT:0,NO_POSITIVE_VALUE:0},reserve,generate}),{status:200,action:null});
 assertEquals(calls,0);
});
Deno.test("limits stop requests and replies are confined to eligible known codes",async()=>{
 let sends=0;
 const generate=async()=>{sends++;return {code:"NO_CLOSE_DATE"}};
 assertEquals(await chooseAuditAction({counts,reserve:async()=>false,generate}),{status:429,action:null});
 assertEquals(await chooseAuditAction({counts,reserve:async()=>undefined,generate}),{status:503,action:null});
 assertEquals(sends,0);
 for(const reply of [{code:"NO_POSITIVE_VALUE"},{code:"UNEXPECTED"},{code:"NO_CLOSE_DATE",text:"unused"},null]){
  assertEquals(await chooseAuditAction({counts,reserve:async()=>true,generate:async()=>reply}),{status:502,action:null});
 }
});
