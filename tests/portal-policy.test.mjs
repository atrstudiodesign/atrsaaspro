import assert from "node:assert/strict";
import test from "node:test";
import {portalSummaryRows,mayApproveProposal,privateProjectFilePath,brDate} from "../supabase/functions/_shared/portal-policy.mjs";
const tenant="tenant-a",client="client-a",row=(id,extra={})=>({id,tenant_id:tenant,client_id:client,internal_notes:"PRIVATE_SENTINEL",material_cost:5000,...extra});
test("portal projection is scoped, drafts/payables/archived rows and internal fields are excluded",()=>{
 const result=portalSummaryRows({tenantId:tenant,clientId:client,projects:[row("project",{budget:2800}),row("other-project",{client_id:"other"})],tickets:[],finance:[row("due",{kind:"receber",amount:150}),row("expense",{kind:"pagar",amount:999}),row("foreign",{tenant_id:"other",kind:"receber"})],proposals:[row("sent",{status:"sent",currency:"EUR"}),row("draft",{status:"draft"}),row("signed",{status:"approved",signed_at:"2026-01-01"}),row("archived",{status:"approved",archived_at:"2026-01-01"}),row("other",{status:"sent",client_id:"other"})],proposalItems:[{id:"item",proposal_id:"sent",tenant_id:tenant,description:"Item",internal_notes:"PRIVATE_SENTINEL"},{id:"other-item",proposal_id:"sent",tenant_id:"other"}],contracts:[row("signed-contract",{status:"signed",source_snapshot:{proposal:{currency:"EUR"},internal_notes:"PRIVATE_SENTINEL"}}),row("draft-contract",{status:"draft"}),row("foreign-contract",{status:"signed",tenant_id:"other"})],orders:[row("done",{status:"done",signature:{user:"PRIVATE_SENTINEL"}}),row("open",{status:"open"})],measurements:[row("draft-measurement",{status:"draft"}),row("approved-measurement",{status:"approved",notes:"PRIVATE_SENTINEL"})],reports:[row("report",{status:"delivered",service_report_items:[row("report-item",{report_id:"report",public_notes:"Entregue"}),row("foreign-item",{report_id:"report",client_id:"other"})]}),row("draft-report",{status:"draft"})],canApprove:true,canAccept:true});
 assert.deepEqual(result.projects.map(x=>x.id),["project"]);
 assert.deepEqual(result.finance.map(x=>x.id),["due"]);
 assert.deepEqual(result.proposals.map(x=>[x.id,x.can_approve]),[["sent",true],["signed",false]]);
 assert.deepEqual(result.proposals[0].items.map(x=>x.id),["item"]);
 assert.deepEqual(result.contracts.map(x=>[x.id,x.currency]),[["signed-contract","EUR"]]);
 assert.deepEqual(result.service_orders.map(x=>[x.id,x.can_accept]),[["done",true],["open",false]]);
 assert.deepEqual(result.measurements.map(x=>x.id),["approved-measurement"]);
 assert.deepEqual(result.service_reports[0].service_report_items.map(x=>x.id),["report-item"]);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_SENTINEL|internal_notes|material_cost|source_snapshot|budget|signature/);
});
test("approval eligibility uses only published, current and unsigned statuses",()=>{
 const today="2026-12-26";
 assert.equal(mayApproveProposal({status:"sent",valid_until:today},true,today),true);
 assert.equal(mayApproveProposal({status:"viewed"},true,today),true);
 for(const proposal of [{status:"draft"},{status:"approved"},{status:"rejected"},{status:"expired"},{status:"sent",valid_until:"2026-12-25"},{status:"sent",valid_until:"bad"},{status:"sent",accepted_at:"1"},{status:"sent",signed_at:"1"},{status:"sent",archived_at:"1"},{status:"sent",approved_at:"1"}])assert.equal(mayApproveProposal(proposal,true,today),false);
 assert.equal(mayApproveProposal({status:"sent"},false,today),false);
 assert.equal(brDate(new Date("2026-12-27T01:00:00Z")),"2026-12-26");
});
test("only the exact tenant/client/project storage path is eligible for URL signing",()=>{
 const file="11111111-1111-4111-8111-111111111111.pdf";
 assert.equal(privateProjectFilePath("t/c/p/"+file,"t","c","p"),true);
 for(const path of ["other/c/p/"+file,"t/other/p/"+file,"t/c/other/"+file,"t/c/p/../"+file,"t/c/p/nested/"+file,"t/c/p/"+file+".exe"])assert.equal(privateProjectFilePath(path,"t","c","p"),false);
});