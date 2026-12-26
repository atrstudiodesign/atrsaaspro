export const SCOPED_DOMAIN='saas.atrstudio.com.br';
export const SCOPED_KEY='engajar_resend_sending_key';
export const ATTESTATION='engajar_resend_domain_attestation';
const normalize=v=>String(v??'').trim().replace(/\.$/,'');
const fresh=(timestamp,now)=>{const ms=Date.parse(timestamp);return Number.isFinite(ms)&&ms<=now&&now-ms<7*24*3600000;};
const dm=v=>/^v=DMARC1\b/i.test(v)&&/;\s*p=(none|quarantine|reject)\b/i.test(v);
// Provider state comes from a privileged, dated dashboard audit. The scoped key cannot read account resources.
// Verify public DNS against the provider's observed records on every send, never renew the attestation automatically.
export async function scopedAudit(proof,sender,lookup,now=Date.now()) {
  if(sender.split('@')[1]!==SCOPED_DOMAIN||proof?.domain!==SCOPED_DOMAIN||!fresh(proof?.observed_at,now)||proof?.domain_verified!==true||proof?.provider_tracking_off!==true||typeof proof.dkim_value!=='string'||!/^p=[A-Za-z0-9+/=]{100,}$/.test(proof.dkim_value))return {domain_verified:false,spf:false,dkim:false,dmarc:false,provider_tracking_off:false,verification_mode:'dashboard-expired'};
  const [dkim,s1,s2,m1,m2]=await Promise.all([
    lookup('resend._domainkey.'+SCOPED_DOMAIN,'TXT'),lookup('send.'+SCOPED_DOMAIN,'CNAME'),lookup('rsend.'+SCOPED_DOMAIN,'CNAME'),lookup('_dmarc.'+SCOPED_DOMAIN,'TXT'),lookup('_dmarc.atrstudio.com.br','TXT')]);
  return {domain_verified:true,spf:s1.map(normalize).includes('send.forge.rmta.net')&&s2.map(normalize).includes('rsend-sae1.forge.rmta.net'),dkim:dkim.includes(proof.dkim_value),dmarc:[...m1,...m2].some(dm),provider_tracking_off:true,verification_mode:'dashboard-dns',attested_at:proof.observed_at};
}
