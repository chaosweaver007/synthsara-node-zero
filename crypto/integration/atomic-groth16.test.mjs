import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {groth16} from 'snarkjs';
import {GrantTree,grantLeaf} from '../grant-tree.mjs';
import {encodeGrant,FIELD} from '../grant-encoding.mjs';
import {openDevelopmentGroth16Consent} from '../groth16-verify-adapter.mjs';
const path=p=>new URL('../circuits/build/'+p,import.meta.url).pathname;
const actionBytes=Buffer.from('development action');
const digest=createHash('sha256').update(actionBytes).digest('hex');
const grant={grantId:'1',executionDomain:'2',scopeIndex:'0',digest,issuedAt:'10',expiresAt:'20',policyDigest:'3'};
const tree=new GrantTree();tree.set(7,grantLeaf('42',grant));
const root=tree.root;
const vKeyPath=path('dev-setup/verification_key.json');
const fingerprint=createHash('sha256').update(readFileSync(vKeyPath)).digest('hex');
const evidence=await groth16.fullProve({secret:'42',envelope:encodeGrant(grant).map(String),root,now:'10',...tree.proof(7)},path('GateZeroConsent_js/GateZeroConsent.wasm'),path('dev-setup/DEV-INSECURE.zkey'),undefined,undefined,{singleThread:true});
const statement={root,rootVersion:1,nullifier:evidence.publicSignals[0],issuedAt:'10',expiresAt:'20',now:'10',actionDigest:digest};
const keys=generateKeyPairSync('ed25519');
test('genuine Groth16 atomic integration',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'groth16-'));
 let now=10,context={grant,actionBytes,root,rootVersion:1},hook=()=>{},badSigner=false;
 const config={developmentOnly:true,vKeyPath,fingerprint,resolveContext:async()=>{hook();return context;},clock:()=>now,receiptPublicKey:keys.publicKey,signReceipt:b=>badSigner?'00'.repeat(64):sign(null,b,keys.privateKey).toString('hex')};
 const db=openDevelopmentGroth16Consent(join(dir,'state.db'),config);
 try{
 db.rotate(root,1);
 assert.throws(()=>openDevelopmentGroth16Consent(join(dir,'wrong.db'),{...config,fingerprint:'00'.repeat(32)}),/KEY_FINGERPRINT/);
 for(let i=0;i<11;i++){const mutated=structuredClone(evidence);mutated.publicSignals[i]=String(BigInt(mutated.publicSignals[i])+1n);await assert.rejects(db.consume(statement,mutated),/PROOF_DENIED/);}
 for(const value of ['01','-1','0x1',String(FIELD),1]){const mutated=structuredClone(evidence);mutated.publicSignals[0]=value;await assert.rejects(db.consume(statement,mutated),/PROOF_DENIED/);}
 for(const field of ['grantId','executionDomain','scopeIndex','policyDigest','issuedAt','expiresAt']){context={...context,grant:{...grant,[field]:String(BigInt(grant[field])+1n)}};await assert.rejects(db.consume(statement,evidence),/PROOF_DENIED/);}
 context={grant,actionBytes:Buffer.from('substitution'),root,rootVersion:1};await assert.rejects(db.consume(statement,evidence),/PROOF_DENIED/);
 context=null;await assert.rejects(db.consume(statement,evidence),/PROOF_DENIED/);
 context={grant,actionBytes,root,rootVersion:1};
 await assert.rejects(db.consume(statement,{...evidence,proof:{}}),/PROOF_DENIED/);
 hook=()=>{db.rotate(root,2);};await assert.rejects(db.consume(statement,evidence),/STALE_ROOT/);
 hook=()=>{now=20;};context={...context,rootVersion:2};const next={...statement,rootVersion:2};
 await assert.rejects(db.consume(next,evidence),/TIME_DENIED/);
 hook=()=>{};now=10;badSigner=true;await assert.rejects(db.consume(next,evidence),/SIGNATURE_DENIED/);assert.equal(db.count(),0);
 badSigner=false;
 const results=await Promise.allSettled(Array.from({length:10},()=>db.consume(next,evidence)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.filter(r=>r.status==='rejected'&&/NULLIFIER_CONSUMED/.test(r.reason.message)).length,9);
 assert.equal(results.find(r=>r.status==='fulfilled').value.status,'VERIFIED_NOT_EXECUTED');assert.equal(db.count(),1);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
test.after(()=>{setImmediate(()=>process.exit(process.exitCode||0));});
