import {DatabaseSync} from 'node:sqlite';
import {createHash,verify} from 'node:crypto';
import {scalar} from './grant-encoding.mjs';
// Reference database only. verifyStatement must authenticate the exact frozen
// statement against a pinned verifier and actual action. No execution authority.
export function openAtomicConsent(path,{verifyStatement,signReceipt,receiptPublicKey,clock=()=>Math.floor(Date.now()/1000)}){
 if(typeof verifyStatement!=='function'||typeof signReceipt!=='function'||receiptPublicKey?.asymmetricKeyType!=='ed25519')throw Error('TRUST_CONFIGURATION');
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=10000; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS consent_head (id INTEGER PRIMARY KEY CHECK(id=1), root TEXT NOT NULL, version INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS consent_burns (nullifier TEXT PRIMARY KEY, receipt TEXT NOT NULL, signature TEXT NOT NULL)');
 function rotate(root,version){
  scalar(root);if(!Number.isSafeInteger(version)||version<1)throw Error('VERSION');
  const r=db.prepare('INSERT INTO consent_head VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET root=excluded.root,version=excluded.version WHERE excluded.version>consent_head.version').run(root,version);
  if(r.changes!==1)throw Error('STALE_VERSION');
 }
 async function consume(statement,proof){
  const s=Object.freeze({...statement});
  const keys=['root','nullifier','issuedAt','expiresAt','now','actionDigest','rootVersion'];
  if(Object.keys(s).length!==keys.length||!keys.every(k=>Object.hasOwn(s,k)))throw Error('STATEMENT_SCHEMA');
  for(const k of ['root','nullifier'])scalar(s[k]);
  for(const k of ['issuedAt','expiresAt','now'])scalar(s[k],1n<<64n);
  if(typeof s.actionDigest!=='string'||!/^[0-9a-f]{64}$/.test(s.actionDigest)||!Number.isSafeInteger(s.rootVersion)||s.rootVersion<1)throw Error('STATEMENT_SCHEMA');
  if(await verifyStatement(s,proof)!==true)throw Error('PROOF_DENIED');
  db.exec('BEGIN IMMEDIATE');
  try{
   const head=db.prepare('SELECT root,version FROM consent_head WHERE id=1').get();
   if(!head||head.root!==s.root||head.version!==s.rootVersion)throw Error('STALE_ROOT');
   const now=clock();
   if(!Number.isSafeInteger(now)||now<0||BigInt(now)<BigInt(s.issuedAt)||BigInt(now)>=BigInt(s.expiresAt)||BigInt(s.now)>BigInt(now)||BigInt(s.now)<BigInt(s.issuedAt)||BigInt(s.now)>=BigInt(s.expiresAt))throw Error('TIME_DENIED');
   if(db.prepare('SELECT 1 FROM consent_burns WHERE nullifier=?').get(s.nullifier))throw Error('NULLIFIER_CONSUMED');
   const payload=JSON.stringify(['consent-burn-v1',s.root,s.rootVersion,s.nullifier,s.actionDigest,s.issuedAt,s.expiresAt,s.now,now]);
   const id=createHash('sha256').update(payload).digest('hex');
   const signature=signReceipt(Buffer.from(payload));
   if(typeof signature!=='string'||!/^[a-f0-9]{128}$/.test(signature)||!verify(null,Buffer.from(payload),receiptPublicKey,Buffer.from(signature,'hex')))throw Error('SIGNATURE_DENIED');
   db.prepare('INSERT INTO consent_burns VALUES(?,?,?)').run(s.nullifier,payload,signature);
   db.exec('COMMIT');return {status:'VERIFIED_NOT_EXECUTED',id,payload,signature};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {rotate,consume,count:()=>db.prepare('SELECT count(*) AS n FROM consent_burns').get().n,close:()=>db.close()};
}
