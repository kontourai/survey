import {test} from "node:test";
import assert from "node:assert/strict";
import {groupReviewSources, sameReviewEvidence} from "../src/index.js";
test("source groups preserve order, separate scopes and isolate missing evidence",()=>{
  const one={scope:"one",source:"a:b"};
  const other={scope:"one:a",source:"b"};
  const missing={scope:"",source:"a:b"};
  const rows=[one,other,missing,one,missing];
  assert.deepEqual(groupReviewSources(rows,r=>r),[[one,one],[other],[missing],[missing]]);
  assert.equal(groupReviewSources(rows,()=>undefined).length,rows.length);
});
test("a prior review only has the same evidence within one subject and field",()=>{
  const key={subject:"one",field:"size",fingerprint:"a"};
  assert.equal(sameReviewEvidence(key,key),true);
  for (const change of [{subject:"another"},{field:"weight"},{fingerprint:"b"},{fingerprint:null}])
    assert.equal(sameReviewEvidence(key,{...key,...change}),false);
  assert.equal(sameReviewEvidence({...key,fingerprint:null},{...key,fingerprint:null}),false);
});
