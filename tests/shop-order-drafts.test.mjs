import test from "node:test";
import assert from "node:assert/strict";
import { draftLinePayload,onboardingProgress } from "../frontend/src/features/shop-orders/model.mjs";

test("drafts accept distinct service references and omit pricing or billing data",()=>{
 assert.deepEqual(draftLinePayload([{service_id:"A",quantity:"2",amountCents:9}]),[{service_id:"A",quantity:2}]);
 assert.equal(draftLinePayload([{service_id:"A",quantity:1},{service_id:"A",quantity:2}]),null);
 assert.equal(draftLinePayload([{service_id:"A",quantity:100}]),null);
 assert.equal(draftLinePayload([{service_id:"A",quantity:1.1}]),null);
 assert.equal(draftLinePayload([]),null);
});
test("onboarding only counts explicit internal preparation flags",()=>{
 assert.equal(onboardingProgress({onboarding_contact:true,onboarding_brief:"true",onboarding_scope:true,paid:true}),2);
 assert.equal(onboardingProgress({paid:true}),0);
});
