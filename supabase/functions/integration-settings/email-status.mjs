// The ATR sending-only key is scoped to one verified sender/domain and tenant.
// This status describes the configuration, never a successful SMTP delivery.
export const DEDICATED_EMAIL_REF="engajar_resend_sending_key";
export const DEDICATED_EMAIL_FROM="comercial@saas.atrstudio.com.br";
export const DEDICATED_EMAIL_OWNER="3137dca3-ea84-4ef8-a78e-f8390800a843";
export const DEDICATED_EMAIL_TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
export const isDedicatedEmail=row=>row?.secret_refs?.api_key===DEDICATED_EMAIL_REF;
export const canUseDedicatedEmail=actor=>actor?.is_super_admin===true&&actor.id===DEDICATED_EMAIL_OWNER&&actor.tenant_id===DEDICATED_EMAIL_TENANT&&String(actor.email||"").toLowerCase()==="tramposshop@gmail.com";
export const canReadPlatformEmail=(actor,row)=>actor?.is_super_admin===true&&(!isDedicatedEmail(row)||canUseDedicatedEmail(actor));
export const canReuseEmailSender=(row,from,newKey)=>!isDedicatedEmail(row)||Boolean(newKey)||String(from||"").trim().toLowerCase()===DEDICATED_EMAIL_FROM;
export function safeEmail(row,now=Date.now()){
 const from=String(row?.config?.from||"").trim();
 const scoped=isDedicatedEmail(row),key=Boolean(row?.secret_refs?.api_key);
 const configured=row?.status==="configured"&&key&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)&&(!scoped||from.toLowerCase()===DEDICATED_EMAIL_FROM);
 const proofTime=scoped?Date.parse(row?.config?.domain_verified_at||""):NaN;
 const recent=Number.isFinite(proofTime)&&proofTime<=now&&now-proofTime<7*24*3600000;
 const sendingStatus=!configured?"not_configured":!scoped?"credential_configured":recent?"domain_verified":"review_required";
 return {provider:"email",status:configured?"configured":"not_configured",configured,
   config:{host:row?.config?.host||"smtp.resend.com",port:Number(row?.config?.port||465),secure:row?.config?.secure!==false,username:row?.config?.username||"resend",from},
   api_key_configured:key,credential_scope:scoped?"verified_saas_sender":key?"platform_key":"none",sending_status:sendingStatus,
   domain_verified_at:Number.isFinite(proofTime)?new Date(proofTime).toISOString():null,
   smtp_status:"not_tested",webhook_status:"separate_modules",updated_at:row?.updated_at||null};
}
