// Node 24 reference subsystem; separate v2 database, no migration or payment.
import {DatabaseSync} from 'node:sqlite';
import {createHash,createPublicKey,sign,verify as verifySig} from 'node:crypto';
const zero='0'.repeat(64);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const str=x=>typeof x==='string'&&x.length>0;
const bytes=x=>Buffer.from(JSON.stringify(x),'utf8');
const hash=x=>createHash('sha256').update(bytes(x)).digest('hex');
function key(k){const p=k?.type==='public'?k:createPublicKey(k);if(p.asymmetricKeyType!=='ed25519')throw Error('ED25519_REQUIRED');return p;}
function valid(k,data,s){return typeof s==='string'&&/^[a-f0-9]{128}$/.test(s)&&verifySig(null,bytes(data),k,Buffer.from(s,'hex'));}
export function receiptTuple(domain,r){
 if(!str(domain)||!integer(r.seq)||r.seq===0||!hex(r.nonceKey)||!hex(r.digest)||!integer(r.timestamp)||!hex(r.prev))throw Error('INVALID_RECEIPT');
 return ['witness-receipt-v2',domain,r.seq,r.nonceKey,r.digest,r.timestamp,r.prev];
}
export function checkpointTuple(domain,c){
 if(!str(domain)||!integer(c.seq)||!hex(c.head)||(c.seq===0&&c.head!==zero))throw Error('INVALID_CHECKPOINT');
 return ['witness-checkpoint-v2',domain,c.seq,c.head];
}
export function signCheckpoint(domain,c,privateKey){return {...c,signature:sign(null,bytes(checkpointTuple(domain,c)),privateKey).toString('hex')};}
export function verifyReceipt(domain,r,publicKey){try{const t=receiptTuple(domain,r);return r.id===hash(t)&&valid(key(publicKey),t,r.signature);}catch{return false;}}
export function openSignedWitness(path,{domain,verifyAuthorization,checkpoint,receiptPublicKey,checkpointPublicKey,signReceipt}){
 if(!str(domain)||![verifyAuthorization,checkpoint,signReceipt].every(f=>typeof f==='function'))throw Error('TRUST_CONFIGURATION_REQUIRED');
 const rp=key(receiptPublicKey),cp=key(checkpointPublicKey);
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=10000; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS signed_receipts (seq INTEGER PRIMARY KEY, nonceKey TEXT UNIQUE NOT NULL, digest TEXT NOT NULL, timestamp INTEGER NOT NULL, prev TEXT NOT NULL, id TEXT NOT NULL, signature TEXT NOT NULL)');
 function inspect(){
  const anchor=checkpoint();
  if(!anchor||!valid(cp,checkpointTuple(domain,anchor),anchor.signature))throw Error('CHECKPOINT_SIGNATURE_INVALID');
  let seq=0,head=zero,matched=anchor.seq===0;
  for(const r of db.prepare('SELECT * FROM signed_receipts ORDER BY seq').iterate()){
   if(r.seq!==++seq||r.prev!==head||!verifyReceipt(domain,r,rp))throw Error('CHAIN_CORRUPT');
   head=r.id;if(seq===anchor.seq)matched=head===anchor.head;
  }
  if(!matched)throw Error('CHECKPOINT_MISMATCH');
  return {seq,head};
 }
 function consume(p){
  db.exec('BEGIN IMMEDIATE');
  try{
   const state=inspect();
   if(!p||p.version!=='settlement-v1'||p.executionDomain!==domain||!['issuer','nonce','zkpProof','harmCheckSig'].every(k=>str(p[k]))||!hex(p.digest)||!integer(p.expiry)||p.expiry<=Math.floor(Date.now()/1000)||verifyAuthorization(p)!==true)throw Error('AUTHORIZATION_DENIED');
   const nonceKey=hash(['witness-nonce-v2',domain,p.issuer,p.nonce]);
   if(db.prepare('SELECT 1 FROM signed_receipts WHERE nonceKey=?').get(nonceKey))throw Error('NONCE_ALREADY_CONSUMED');
   const r={seq:state.seq+1,nonceKey,digest:p.digest,timestamp:Date.now(),prev:state.head};
   const t=receiptTuple(domain,r);r.id=hash(t);r.signature=signReceipt(bytes(t));
   if(!verifyReceipt(domain,r,rp))throw Error('RECEIPT_SIGNATURE_INVALID');
   db.prepare('INSERT INTO signed_receipts VALUES (?,?,?,?,?,?,?)').run(r.seq,r.nonceKey,r.digest,r.timestamp,r.prev,r.id,r.signature);
   db.exec('COMMIT');return {status:'VERIFIED_NOT_EXECUTED',receipt:r};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {inspect,consume,close:()=>db.close()};
}
