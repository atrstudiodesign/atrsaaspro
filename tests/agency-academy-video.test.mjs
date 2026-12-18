import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {lessons} from "../supabase/functions/agency-academy-video/atlas.mjs";

const reviewed = {
 prospeccao:"b0da7a4cb5cc0f5dcb62b19fcfdf3be4bae3dfb48154c104bbe75ccae7fd5f1f",
 operacao:"74d7beaf7a24d347844793bbb8ca13546137a36fb19da6e8b34a6dfcc4341a35",
 preco:"467c9106ef88895bb64b2997832bba3b3aefcbc05aebe573f7d0d6bbb6c357a9",
};
function* boxes(bytes, start = 0, end = bytes.length) {
 for(let p=start;p<end;) {
  assert.ok(p+8<=end,"Incomplete MP4 box header");
  const length=bytes.readUInt32BE(p);
  assert.ok(length>=8&&p+length<=end,"Invalid MP4 box length");
  yield {type:bytes.toString("ascii",p+4,p+8),start:p+8,end:p+length};
  p+=length;
 }
}
test("private course bundle contains the three reviewed MP4 lessons with narration",()=>{
 assert.deepEqual(Object.keys(lessons),Object.keys(reviewed));
 for(const [id,clip] of Object.entries(lessons)){
  const bytes=Buffer.from(clip,"base64");
  assert.ok(bytes.byteLength>150000&&bytes.byteLength<550000);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),reviewed[id]);
  const roots=[...boxes(bytes)];
  assert.equal(roots[0].type,"ftyp");
  const moov=roots.find(x=>x.type==="moov");
  assert.ok(moov);
  const handlers=[...boxes(bytes,moov.start,moov.end)]
   .filter(x=>x.type==="trak")
   .flatMap(x=>[...boxes(bytes,x.start,x.end)].filter(y=>y.type==="mdia"))
   .flatMap(x=>[...boxes(bytes,x.start,x.end)].filter(y=>y.type==="hdlr"))
   .map(x=>bytes.toString("ascii",x.start+8,x.start+12));
  assert.ok(handlers.includes("vide"),"Video track is missing");
  assert.ok(handlers.includes("soun"),"Narration track is missing");
 }
});
