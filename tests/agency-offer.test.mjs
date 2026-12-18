import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { agencyOfferItems, agencyOfferVisible } from "../frontend/src/features/agency-pilot/offer.mjs";

test("rollout da vitrine é desligado por padrão e exige valor explícito", () => {
  for (const value of [undefined, null, "", false, true, "false", "TRUE", " true ", "1"]) {
    assert.equal(agencyOfferVisible(value), false);
  }
  assert.equal(agencyOfferVisible("true"), true);
});

test("vitrine não anuncia preço, checkout ou abertura de contratação do premium", () => {
  const path = new URL("../frontend/src/components/AgencyOffer.jsx", import.meta.url);
  const source = readFileSync(path, "utf8");
  assert.match(source, /Ainda não disponível para contratação/);
  assert.match(source, /to="\/planos"/);
  assert.doesNotMatch(source + JSON.stringify(agencyOfferItems), /R\$|checkout|\/registrar|whatsapp/i);
});
