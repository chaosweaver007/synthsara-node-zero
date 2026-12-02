import {groth16} from 'snarkjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {scalar,encodeGrant} from './grant-encoding.mjs';
import {openAtomicConsent} from './atomic-consent.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
// Development only. The resolver is trusted host code, never request context.
// It must independently authenticate the grant, action bytes and root version.
export function createGroth16Verifier({vKeyPath,fingerprint,resolveContext,developmentOnly}){
 if(developmentOnly!==true||typeof resolveContext!=='function'||typeof fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(fingerprint))throw Error('TRUST_CONFIGURATION');
 const raw=readFileSync(vKeyPath);
 if(hash(raw)!==fingerprint)throw Error('KEY_FINGERPRINT');
 const key=JSON.parse(raw);
 if(key.protocol!=='groth16'||key.curve!=='bn128'||key.nPublic!==11||key.IC?.length!==12)throw Error('KEY_SCHEMA');
 return async function verifyStatement(s,evidence){
  try{
   const {proof,publicSignals}=structuredClone(evidence);
   if(!Array.isArray(publicSignals)||publicSignals.length!==11)return false;
   publicSignals.forEach(v=>scalar(v));
   if(!proof||proof.protocol!=='groth16'||proof.curve!=='bn128')return false;
   const context=await resolveContext(s);
   if(!context||!(context.actionBytes instanceof Uint8Array)||context.root!==s.root||context.rootVersion!==s.rootVersion)return false;
   const digest=hash(context.actionBytes);
   if(digest!==s.actionDigest||digest!==context.grant.digest||context.grant.issuedAt!==s.issuedAt||context.grant.expiresAt!==s.expiresAt)return false;
   const expected=[s.nullifier,...encodeGrant(context.grant).map(String),s.root,s.now];
   if(!expected.every((v,i)=>v===publicSignals[i]))return false;
   return await groth16.verify(key,publicSignals,proof)===true;
  }catch{return false;}
 };
}
export function openDevelopmentGroth16Consent(path,config){
 const verifyStatement=createGroth16Verifier(config);
 return openAtomicConsent(path,{verifyStatement,signReceipt:config.signReceipt,receiptPublicKey:config.receiptPublicKey,clock:config.clock});
}
