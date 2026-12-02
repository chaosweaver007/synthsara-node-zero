import test from 'node:test';
import assert from 'node:assert/strict';
import {GrantTree,grantLeaf,verifyMembership,DEPTH} from './grant-tree.mjs';
import {deriveActionNullifier} from './grant-auth.mjs';
import {FIELD} from './grant-encoding.mjs';
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'1',expiresAt:'2',policyDigest:'3'};
test('ZK-ROOT-001: unrelated grant changes root but not nullifier',()=>{
 const t=new GrantTree(),l=grantLeaf('42',g),n=deriveActionNullifier('42',g);
 const r=t.set(7,l),p=t.proof(7);
 assert.equal(p.siblings.length,DEPTH);assert.ok(verifyMembership(l,p,r));
 t.set(2**20-1,grantLeaf('43',{...g,grantId:'2'}));
 assert.notEqual(t.root,r);assert.equal(deriveActionNullifier('42',g),n);
 assert.ok(!verifyMembership(l,p,t.root));assert.ok(verifyMembership(l,t.proof(7),t.root));
});
test('ZK-PARAM-001: every substituted envelope field fails membership',()=>{
 const t=new GrantTree();t.set(7,grantLeaf('42',g));const p=t.proof(7);
 for(const [k,v] of Object.entries({grantId:'2',executionDomain:'3',scopeIndex:'1',digest:'fe'+'ff'.repeat(31),issuedAt:'0',expiresAt:'3',policyDigest:'4'}))
 assert.equal(verifyMembership(grantLeaf('42',{...g,[k]:v}),p,t.root),false,k);
 assert.ok(!verifyMembership(grantLeaf('43',g),p,t.root));
});
test('revocation removes membership and restores empty root',()=>{
 const t=new GrantTree(),r=t.root,l=grantLeaf('42',g);t.set(0,l);const p=t.proof(0);t.set(0,'0');
 assert.equal(t.root,r);assert.ok(!verifyMembership(l,p,t.root));assert.ok(!verifyMembership('0',t.proof(0),t.root));
});
test('reject malformed path, scalar and index',()=>{
 const t=new GrantTree(),l=grantLeaf('42',g);t.set(7,l);const p=t.proof(7);
 assert.ok(!verifyMembership(l,{...p,indices:[2,...p.indices.slice(1)]},t.root));
 assert.ok(!verifyMembership(l,{...p,siblings:p.siblings.slice(1)},t.root));
 assert.ok(!verifyMembership(l,{...p,siblings:[FIELD.toString(),...p.siblings.slice(1)]},t.root));
 for(const i of [-1,2**20,0.5])assert.throws(()=>t.proof(i));
 assert.throws(()=>t.set(0,FIELD.toString()));
});
test('insertion order yields identical root',()=>{
 const a=new GrantTree(),b=new GrantTree(),l=grantLeaf('42',g),m=grantLeaf('43',{...g,grantId:'2'});
 a.set(7,l);a.set(8,m);b.set(8,m);b.set(7,l);assert.equal(a.root,b.root);
});
