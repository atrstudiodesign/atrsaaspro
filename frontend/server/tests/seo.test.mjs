import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seoSummary,validAudit,indexLabel,sourceLabel,safeSiteHref} from '../../src/lib/seo-model.mjs';
test('legacy manual figures do not become verified score/indexation',()=>{
 const site={status:'active',audit_score:0,indexed_pages:150,last_audit_at:'2026-01-01',issues:[]};
 assert.equal(validAudit(site),null);assert.deepEqual(seoSummary([site]),{sites:1,audited:0,score:null,issues:null,inspected:0});
 assert.equal(sourceLabel(null),'Não consultado');assert.equal(indexLabel(null),'Não verificada');
});
test('partial audits count only audited active sites and actual inspected URLs',()=>{
 const s=seoSummary([{status:'active',technical_audit:{version:1,status:'complete',score:80,issues:[{title:'Title'}]},google_data:{sources:{indexation:{status:'ok'}}}},{status:'active',audit_score:100},{status:'paused',technical_audit:{version:1,status:'complete',score:0,issues:[{},{}]}}]);
 assert.deepEqual(s,{sites:2,audited:1,score:80,issues:1,inspected:1});assert.equal(indexLabel({status:'error',verdict:'PASS'}),'Não verificada');
 assert.equal(indexLabel({status:'ok',verdict:'PASS'}),'URL indexada');assert.equal(safeSiteHref('javascript:alert(1)'),null);
});
