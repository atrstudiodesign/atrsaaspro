export function engajarAccess(user){
 return user?.id==="3137dca3-ea84-4ef8-a78e-f8390800a843"&&String(user?.email||"").trim().toLowerCase()==="tramposshop@gmail.com"&&user?.is_super_admin===true&&user?.role!=="client"&&user?.tenant_id==="d400a7f3-caa7-49f8-821d-0ead9302612b"&&user?.tenant?.status==="active"&&(!user?.active_tenant_id||user.active_tenant_id===user.tenant_id);
}
