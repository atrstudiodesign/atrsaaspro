import test from "node:test";
import assert from "node:assert/strict";
import {agencyPilotTenant,agencyStatusTenant} from "../supabase/functions/_shared/agency-pilot-rollout.mjs";
test("temporary status rollout defaults to one tenant unless full mode is explicitly enabled",()=>{
 for(const flag of [undefined,"","pilot","ENTITLEMENT","off"])assert.equal(agencyStatusTenant(flag),agencyPilotTenant);
 assert.equal(agencyStatusTenant("entitlement"),undefined);
});
