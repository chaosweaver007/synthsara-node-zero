import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {groth16} from 'snarkjs';
import {GrantTree,grantLeaf} from './grant-tree.mjs';
import {encodeGrant} from './grant-encoding.mjs';
import {deriveActionNullifier} from './grant-auth.mjs';
const [zkey,vkey]=process.argv.slice(2);
if(!zkey||!vkey)throw Error('Usage: node groth16-dev.mjs DEV.zkey verification_key.json');
const g={grantId:'1',executionDomain:'2',scopeIndex:'0',digest:'ff'.repeat(32),issuedAt:'10',expiresAt:'20',policyDigest:'3'};
const tree=new GrantTree();tree.set(7,grantLeaf('42',g));
const input={secret:'42',envelope:encodeGrant(g).map(String),root:tree.root,now:'10',...tree.proof(7)};
const start=performance.now();
const {proof,publicSignals}=await groth16.fullProve(input,new URL('./circuits/build/GateZeroConsent_js/GateZeroConsent.wasm',import.meta.url).pathname,zkey,undefined,undefined,{singleThread:true});
const proveMs=performance.now()-start;
// Circom public inputs follow declaration order, not the public list order.
const expected=[deriveActionNullifier('42',g),...input.envelope,tree.root,'10'];
assert.deepEqual(publicSignals,expected);
const vk=JSON.parse(readFileSync(vkey,'utf8'));
const vstart=performance.now();assert.equal(await groth16.verify(vk,publicSignals,proof),true);
const verifyMs=performance.now()-vstart;
for(let i=0;i<publicSignals.length;i++){const mutated=[...publicSignals];mutated[i]=String(BigInt(mutated[i])+1n);assert.equal(await groth16.verify(vk,mutated,proof),false,'public signal '+i);}
console.log(JSON.stringify({developmentOnly:true,proveMs,verifyMs,publicSignals:publicSignals.length,mutationsRejected:publicSignals.length,peakRssKiB:process.resourceUsage().maxRSS}));
process.exit(0);
