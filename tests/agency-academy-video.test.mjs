import test from "node:test";
import assert from "node:assert/strict";
import {lessons} from "../supabase/functions/agency-academy-video/atlas.mjs";
test("private course bundle has only the three reviewed MP4 lessons",()=>{
 assert.deepEqual(Object.keys(lessons),["prospeccao","operacao","preco"]);
 for(const clip of Object.values(lessons)){
  const bytes=Buffer.from(clip,"base64");
  assert.ok(bytes.byteLength>150000&&bytes.byteLength<300000);
  assert.equal(bytes.toString("ascii",4,8),"ftyp");
 }
});
