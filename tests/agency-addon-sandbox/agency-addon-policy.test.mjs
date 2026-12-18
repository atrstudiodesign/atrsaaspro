import test from "node:test";
import assert from "node:assert/strict";
import {agencyPaidPeriodIsCurrent,resolveAgencyAddonPeriod} from "./agency-addon-policy.mjs";

const date = x => Date.parse(x+"T12:00:00Z");
const start=date("2026-12-18"), end=date("2027-01-18"), now=date("2026-12-19");
const order=Object.freeze({id:"synthetic-A",tenantId:"tenant-A",providerAccountId:"sandbox-account",
  providerCustomerId:"synthetic-customer",providerPaymentId:"synthetic-payment",
  sku:"agency_management",currency:"BRL",amountCents:123,environment:"sandbox",
  periodStart:start,periodEnd:end});
const payment=Object.freeze({provider:"asaas",accountId:"sandbox-account",environment:"sandbox",
  id:"synthetic-payment",customerId:"synthetic-customer",externalReference:"atrsaas-agency-addon:synthetic-A",
  status:"RECEIVED",currency:"BRL",amountCents:123,billingType:"CREDIT_CARD",
  deleted:false,hasRefundOrDispute:false});

test("checkout success, confirmation without settlement and cash are not activation",()=>{
  for(const status of ["CHECKOUT_PAID","PENDING","AUTHORIZED","CONFIRMED","RECEIVED_IN_CASH","FUTURE_UNMAPPED"]) {
    assert.equal(resolveAgencyAddonPeriod(order,{...payment,status},now).outcome,"hold");
  }
  assert.equal(resolveAgencyAddonPeriod(order,{...payment,billingType:"RECEIVED_IN_CASH"},now).outcome,"hold");
});
test("only the exact verified order, account, customer and amount can activate",()=>{
  for(const patch of [{id:"other"},{customerId:"other"},{accountId:"other"},
      {externalReference:"atrsaas|another-tenant|some-plan"},{environment:"production"}]) {
    assert.equal(resolveAgencyAddonPeriod(order,{...payment,...patch},now).outcome,"reject");
  }
  for(const patch of [{amountCents:122},{amountCents:Infinity},{amountCents:"123"},{currency:"USD"},
      {hasRefundOrDispute:undefined},{deleted:undefined}]) {
    assert.equal(resolveAgencyAddonPeriod(order,{...payment,...patch},now).outcome,"hold");
  }
  assert.equal(resolveAgencyAddonPeriod(order,payment,now).outcome,"settled-period");
});
test("replaying verification never extends the fixed period or grants another tenant",()=>{
  const settled=resolveAgencyAddonPeriod(order,payment,now);
  assert.deepEqual(settled,resolveAgencyAddonPeriod(order,payment,now+1000));
  assert.equal(agencyPaidPeriodIsCurrent(settled,"tenant-A",now),true);
  assert.equal(agencyPaidPeriodIsCurrent(settled,"tenant-B",now),false);
  assert.equal(agencyPaidPeriodIsCurrent(settled,"tenant-A",start-1),false);
  assert.equal(agencyPaidPeriodIsCurrent(settled,"tenant-A",end),false);
  assert.equal(resolveAgencyAddonPeriod(order,payment,end).outcome,"hold");
});
test("refund or chargeback revokes the specific paid period, not another period or tenant",()=>{
  for(const status of ["REFUNDED","REFUND_IN_PROGRESS","PARTIALLY_REFUNDED","CHARGEBACK_REQUESTED",
      "CHARGEBACK_DISPUTE","AWAITING_CHARGEBACK_REVERSAL","DELETED"]) {
    const result=resolveAgencyAddonPeriod(order,{...payment,status},now);
    assert.deepEqual(result,{outcome:"revoke-period",orderId:"synthetic-A",tenantId:"tenant-A"});
    assert.equal(agencyPaidPeriodIsCurrent(result,"tenant-A",now),false);
  }
  assert.equal(resolveAgencyAddonPeriod(order,{...payment,deleted:true},now).outcome,"revoke-period");
  assert.equal(resolveAgencyAddonPeriod(order,{...payment,hasRefundOrDispute:true},now).outcome,"revoke-period");
});
test("no configured amount, no billing environment, and no unbounded period means no activation",()=>{
  for(const patch of [{amountCents:0},{amountCents:null},{currency:"EUR"},{environment:null},
      {periodEnd:Infinity},{periodStart:end},{sku:"another-plan"},{tenantId:null}]) {
    assert.equal(resolveAgencyAddonPeriod({...order,...patch},payment,now).outcome,"reject");
  }
});
