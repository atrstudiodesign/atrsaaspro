import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { reviewLink, googleReviewPattern } from "../frontend/src/features/shop-locations/review-link.mjs";

const shortLink="https://g.page/r/Review_Test1/review";
const placeLink="https://search.google.com/local/writereview?placeid=ChIJ_test123";

test("accepts only direct Google review destinations",()=>{
  assert.equal(reviewLink("  "+shortLink+" "),shortLink);
  assert.equal(reviewLink(placeLink),placeLink);
  for(const link of [null,42,"","http://g.page/r/abcd/review","https://example.test/a","https://maps.app.goo.gl/abc",shortLink+"?x=1",shortLink+"#extra",placeLink+"&extra=1",shortLink.replace("Review_Test1","ab cd")]){
    assert.equal(reviewLink(link),"",String(link));
  }
});

test("review feature preserves permission boundaries and stores no external activity",()=>{
  const api=readFileSync(new URL("../supabase/functions/operational-api/index.ts",import.meta.url),"utf8").split('if(path==="/shop-locations"||')[1].split('if(path==="/shop-portfolio"')[0];
  assert.ok(api.includes(googleReviewPattern.toString()),"frontend and API use the same allowlist");
  assert.match(api,/requirePermission\("services.read"\)/);
  assert.match(api,/requirePermission\("services.write"\)/);
  assert.match(api,/\.eq\("tenant_id",tid\)/);
  assert.match(api,/if\(Object.hasOwn\(body,"google_review_url"\)\)/);
  assert.doesNotMatch(api,/\bfetch\(/);
  const panel=readFileSync(new URL("../frontend/src/features/shop-locations/ShopLocationsPanel.jsx",import.meta.url),"utf8");
  assert.match(panel,/row.active&&reviewLink\(row.google_review_url\)/);
  assert.match(panel,/<QRCodeSVG[^>]+value=\{url\}/);
  assert.match(panel,/rel="noopener noreferrer"/);
});
