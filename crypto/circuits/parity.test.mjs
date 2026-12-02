import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encodeGrant} from '../grant-encoding.mjs';
import {deriveGrantAuth,deriveActionNullifier} from '../grant-auth.mjs';
import createWitnessCalculator from './build/GrantParity_js/witness_calculator.js';
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'1',expiresAt:'2',policyDigest:'3'};
test('compiled witness matches fixed Android vectors',async()=>{
 const calc=await createWitnessCalculator(readFileSync(new URL('./build/GrantParity_js/GrantParity.wasm',import.meta.url)));
 const w=await calc.calculateWitness({secret:'42',envelope:encodeGrant(g).map(String)},true);
 assert.equal(String(w[1]),'15745631873923348512557154246304871635882030204564118470291041365770216911340');
 assert.equal(String(w[2]),'4540226777137142997945725507602340711806537650489612090506566213114500959337');
 assert.equal(String(w[1]),deriveGrantAuth('42',g));
 assert.equal(String(w[2]),deriveActionNullifier('42',g));
});
