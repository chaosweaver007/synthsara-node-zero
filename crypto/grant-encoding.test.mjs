import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD,scalar,digestLimbs,encodeGrant} from './grant-encoding.mjs';
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'1',expiresAt:'2',policyDigest:'3'};
test('full digest survives limb encoding',()=>{const [h,l]=digestLimbs(g.digest);assert.equal((h<<128n)+l,(1n<<256n)-1n)});
test('reject field aliases and noncanonical scalars',()=>{for(const x of [FIELD.toString(),(FIELD+1n).toString(),'01','-1','1e2',1])assert.throws(()=>scalar(x))});
test('reject malformed digest',()=>{for(const x of ['FF'.repeat(32),'f'.repeat(63),'0x'+g.digest])assert.throws(()=>digestLimbs(x))});
test('strict envelope and temporal bounds',()=>{assert.equal(encodeGrant(g).length,8);for(const x of [{...g,expiresAt:'1'},{...g,issuedAt:(1n<<64n).toString()},{...g,extra:1},{...g,grantId:FIELD.toString()}])assert.throws(()=>encodeGrant(x))});
