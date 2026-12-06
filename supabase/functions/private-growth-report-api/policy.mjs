export const ownerEmail = "tramposshop@gmail.com";
const normalized = value => String(value ?? "").trim().toLowerCase();
export function reportOwnerAllowed(user, profile, now = Date.now()) {
  if (!user?.id || !user.email_confirmed_at || user.is_anonymous === true
    || normalized(user.email) !== ownerEmail || (user.banned_until && Date.parse(user.banned_until) > now)) return false;
  return profile?.id === user.id && profile.is_super_admin === true
    && normalized(profile.email) === ownerEmail && !!profile.tenant_id
    && (profile.active_tenant_id || profile.tenant_id) === profile.tenant_id;
}
