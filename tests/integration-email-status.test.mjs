import test from "node:test";
import assert from "node:assert/strict";
import {safeEmail,canReadPlatformEmail,canReuseEmailSender,DEDICATED_EMAIL_REF,DEDICATED_EMAIL_OWNER,DEDICATED_EMAIL_TENANT,DEDICATED_EMAIL_FROM} from "../supabase/functions/integration-settings/email-status.mjs";
const owner={id:DEDICATED_EMAIL_OWNER,tenant_id:DEDICATED_EMAIL_TENANT,email:"tramposshop@gmail.com",is_super_admin:true};
const now=Date.parse("2026-12-26T17:00:00Z");
const row={status:"configured",config:{from:DEDICATED_EMAIL_FROM,domain_verified_at:"2026-12-26T14:43:59Z"},secret_refs:{api_key:DEDICATED_EMAIL_REF,never_return:"secret-fixture"}};
test("platform email has real configured boolean and no false SMTP/webhook verification",()=>{
 assert.equal(safeEmail(null,now).configured,false);
 const status=safeEmail(row,now);
 assert.equal(status.configured,true);assert.equal(status.sending_status,"domain_verified");assert.equal(status.smtp_status,"not_tested");assert.equal(status.webhook_status,"separate_modules");
 assert.equal(JSON.stringify(status).includes(DEDICATED_EMAIL_REF),false);assert.equal(JSON.stringify(status).includes("secret-fixture"),false);
});
test("stale or missing metadata is review required, not a fresh verification",()=>{
 assert.equal(safeEmail(row,now+8*86400000).sending_status,"review_required");
 assert.equal(safeEmail({...row,config:{from:DEDICATED_EMAIL_FROM}},now).sending_status,"review_required");
});
test("dedicated credential is restricted to the specified owner and tenant",()=>{
 assert.equal(canReadPlatformEmail(owner,row),true);assert.equal(canReadPlatformEmail({...owner,tenant_id:"another"},row),false);
 assert.equal(canReadPlatformEmail({...owner,id:"another"},row),false);assert.equal(canReadPlatformEmail({...owner,email:"another@example.invalid"},row),false);
 assert.equal(canReadPlatformEmail({...owner,is_super_admin:false},row),false);
 assert.equal(canReuseEmailSender(row,DEDICATED_EMAIL_FROM,""),true);
 assert.equal(canReuseEmailSender(row,"another@saas.atrstudio.com.br",""),false);
 assert.equal(canReuseEmailSender(row,"another@example.invalid","re_new_fixture"),true);
 assert.equal(safeEmail({...row,config:{...row.config,from:"another@saas.atrstudio.com.br"}},now).configured,false);
});
test("generic platform credentials stay distinct and are not declared domain verified",()=>{
 const generic={status:"configured",config:{from:"sender@example.invalid"},secret_refs:{api_key:"platform_fixture"}};
 assert.equal(safeEmail(generic,now).configured,true);assert.equal(safeEmail(generic,now).sending_status,"credential_configured");
 assert.equal(safeEmail(generic,now).credential_scope,"platform_key");assert.equal(canReuseEmailSender(generic,"other@example.invalid",""),true);
 assert.equal(canReadPlatformEmail({...owner,id:"another"},generic),true);
});
