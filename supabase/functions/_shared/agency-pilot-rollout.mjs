// Temporary server-side scope for the first rollout. A valid signed-in membership
// and an unexpired grant are still required by agency_access_v1.
export const agencyPilotTenant="d400a7f3-caa7-49f8-821d-0ead9302612b";
export const agencyStatusTenant=(mode)=>mode==="entitlement"?undefined:agencyPilotTenant;
