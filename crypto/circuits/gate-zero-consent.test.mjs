import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encodeGrant} from '../grant-encoding.mjs';
import {deriveActionNullifier} from '../grant-auth.mjs';
import {GrantTree,grantLeaf} from '../grant-tree.mjs';
import createCalculator from './build/GateZeroConsent_js/witness_calculator.js';
const wasm=readFileSync(new URL('./build/GateZeroConsent_js/GateZeroConsent.wasm',import.meta.url));
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'10',expiresAt:'20',policyDigest:'3'};
function fixture(){
 const t=new GrantTree();t.set(7,grantLeaf('42',g));
 const input=()=>({secret:'42',envelope:encodeGrant(g).map(String),root:t.root,now:'10',...t.proof(7)});
 return {t,input};
}
async function witness(input){return (await createCalculator(wasm)).calculateWitness(input,true);}
test('valid membership and half-open time boundaries',async()=>{
 const {input}=fixture();
 for(const now of ['10','19'])assert.equal(String((await witness({...input(),now}))[1]),deriveActionNullifier('42',g));
 for(const now of ['9','20','21','18446744073709551616'])await assert.rejects(()=>witness({...input(),now}));
});
test('all eight envelope signals bind membership',async()=>{
 const {input}=fixture();
 for(let i=0;i<8;i++){const p=input();p.envelope[i]=String(BigInt(p.envelope[i])- (i===2? -1n:1n));await assert.rejects(()=>witness(p),undefined,'envelope '+i);}
});
test('invalid secret, direction, sibling and root reject',async()=>{
 const {input}=fixture();
 for(const secret of ['0','43'])await assert.rejects(()=>witness({...input(),secret}));
 const p=input();p.indices[0]=2;await assert.rejects(()=>witness(p));
 const q=input();q.siblings[0]=String(BigInt(q.siblings[0])+1n);await assert.rejects(()=>witness(q));
 await assert.rejects(()=>witness({...input(),root:'0'}));
});
test('root rollover preserves nullifier; old path fails new root',async()=>{
 const {t,input}=fixture();const old=input(),n=String((await witness(old))[1]);
 t.set(2**20-1,grantLeaf('43',{...g,grantId:'2'}));
 assert.notEqual(t.root,old.root);
 await assert.rejects(()=>witness({...old,root:t.root}));
 assert.equal(String((await witness(input()))[1]),n);
 // Historical membership remains valid against its own historical root.
 assert.equal(String((await witness(old))[1]),n);
 t.set(7,'0');await assert.rejects(()=>witness(input()));
});
