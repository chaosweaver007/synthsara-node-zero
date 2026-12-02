import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveGrantAuth as A,deriveActionNullifier as N} from './grant-auth.mjs';
import {FIELD} from './grant-encoding.mjs';
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'1',expiresAt:'2',policyDigest:'3'};
test('fixed Android vectors',()=>{assert.equal(A('42',g),'15745631873923348512557154246304871635882030204564118470291041365770216911340');assert.equal(N('42',g),'4540226777137142997945725507602340711806537650489612090506566213114500959337')});
test('each envelope field binds authorization',()=>{for(const [k,v] of Object.entries({grantId:'2',executionDomain:'3',scopeIndex:'1',digest:'fe'+'ff'.repeat(31),issuedAt:'0',expiresAt:'3',policyDigest:'4'}))assert.notEqual(A('42',{...g,[k]:v}),A('42',g),k)});
test('secret and nullifier scope binding',()=>{assert.notEqual(A('43',g),A('42',g));assert.notEqual(N('43',g),N('42',g));for(const k of ['grantId','executionDomain','scopeIndex'])assert.notEqual(N('42',{...g,[k]:'9'}),N('42',g));assert.equal(N('42',{...g,expiresAt:'3'}),N('42',g));assert.notEqual(A('42',g),N('42',g))});
test('reject invalid secrets and grant inputs',()=>{for(const s of ['0','01','-1',FIELD.toString(),42]){assert.throws(()=>A(s,g));assert.throws(()=>N(s,g))}assert.throws(()=>A('42',{...g,grantId:'01'}));assert.throws(()=>N('42',{...g,root:'1'}))});
