import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {openAtomicConsent} from './atomic-consent.mjs';
import {GrantTree,grantLeaf} from './grant-tree.mjs';
import {encodeGrant} from './grant-encoding.mjs';
import {deriveActionNullifier} from './grant-auth.mjs';
import createCalculator from './circuits/build/GateZeroConsent_js/witness_calculator.js';
const wasm=readFileSync(new URL('./circuits/build/GateZeroConsent_js/GateZeroConsent.wasm',import.meta.url));
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'10',expiresAt:'20',policyDigest:'3'};
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'consent-')),path=join(dir,'db');
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const tree=new GrantTree();tree.set(7,grantLeaf('42',g));
 const statement={root:tree.root,rootVersion:1,nullifier:deriveActionNullifier('42',g),issuedAt:'10',expiresAt:'20',now:'10',actionDigest:g.digest};
 const proof={secret:'42',envelope:encodeGrant(g).map(String),root:tree.root,now:'10',...tree.proof(7)};
 let now=10,failSign=false,hook=()=>{};
 // Test-only witness calculation, NOT a zero-knowledge proof verifier.
 const options={clock:()=>now,receiptPublicKey:publicKey,signReceipt:b=>{if(failSign)throw Error('SIGNER_OFFLINE');return sign(null,b,privateKey).toString('hex');},verifyStatement:async(s,p)=>{
  if(s.root!==p.root||s.now!==p.now||s.issuedAt!==p.envelope[5]||s.expiresAt!==p.envelope[6]||s.actionDigest!==g.digest||p.envelope.join(',')!==encodeGrant(g).map(String).join(','))return false;
  const w=await (await createCalculator(wasm)).calculateWitness(p,true);
  await hook();return String(w[1])===s.nullifier;
 }};
 const a=openAtomicConsent(path,options),b=openAtomicConsent(path,options);a.rotate(tree.root,1);
 t.after(()=>{a.close();b.close();rmSync(dir,{recursive:true,force:true});});
 return {a,b,tree,statement,proof,setHook:f=>hook=f,setTime:v=>now=v,setFail:v=>failSign=v};
}
test('concurrent verified requests burn exactly once',async t=>{
 const {a,b,statement,proof}=setup(t);
 const results=await Promise.allSettled(Array.from({length:10},(_,i)=>(i%2?a:b).consume(statement,proof)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.filter(r=>r.status==='rejected'&&r.reason.message==='NULLIFIER_CONSUMED').length,9);assert.equal(a.count(),1);
});
test('revocation after witness verification but before transaction denies',async t=>{
 const {a,b,tree,statement,proof,setHook}=setup(t);
 setHook(()=>{tree.set(7,'0');b.rotate(tree.root,2);});
 await assert.rejects(()=>a.consume(statement,proof),/STALE_ROOT/);assert.equal(a.count(),0);
});
test('expiry during verification denies',async t=>{
 const {a,statement,proof,setHook,setTime}=setup(t);
 setHook(()=>setTime(20));await assert.rejects(()=>a.consume(statement,proof),/TIME_DENIED/);assert.equal(a.count(),0);
});
test('signing failure rolls back burn',async t=>{
 const {a,statement,proof,setFail}=setup(t);setFail(true);
 await assert.rejects(()=>a.consume(statement,proof),/SIGNER_OFFLINE/);assert.equal(a.count(),0);
 setFail(false);assert.equal((await a.consume(statement,proof)).status,'VERIFIED_NOT_EXECUTED');assert.equal(a.count(),1);
});
test('statement substitution and root version rollback denied',async t=>{
 const {a,statement,proof}=setup(t);
 await assert.rejects(()=>a.consume({...statement,nullifier:'1'},proof),/PROOF_DENIED/);
 assert.throws(()=>a.rotate(statement.root,1),/STALE_VERSION/);assert.equal(a.count(),0);
});
