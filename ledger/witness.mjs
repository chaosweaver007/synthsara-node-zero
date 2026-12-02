// Server-side reference only. Requires Node 24; never import into browser.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const genesis = '0'.repeat(64);
export function openWitness(path, {verify, domain, checkpoint}){
 if(typeof verify!=='function'||typeof checkpoint!=='function'||!domain) throw Error('TRUST_CONFIGURATION_REQUIRED');
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=10000; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS receipts (seq INTEGER PRIMARY KEY, nonceKey TEXT UNIQUE NOT NULL, digest TEXT NOT NULL, timestamp INTEGER NOT NULL, prev TEXT NOT NULL, id TEXT NOT NULL)');
 function inspect(){
  let head=genesis, seq=0;
  const trusted=checkpoint();
  if(!trusted || !Number.isSafeInteger(trusted.seq)||trusted.seq<0||typeof trusted.head!=='string')throw Error('CHECKPOINT_REQUIRED');
  let matched=trusted.seq===0&&trusted.head===genesis;
  for(const row of db.prepare('SELECT * FROM receipts ORDER BY seq').iterate()){
   if(row.seq!==++seq||row.prev!==head||row.id!==hash([seq,row.nonceKey,row.digest,row.timestamp,head]))throw Error('CHAIN_CORRUPT');
   head=row.id;
   if(seq===trusted.seq)matched=head===trusted.head;
  }
  if(!matched)throw Error('CHECKPOINT_MISMATCH');
  return {seq,head};
 }
 function consume(p){
  db.exec('BEGIN IMMEDIATE');
  try{
   const state=inspect();
   if(!p||p.version!=='settlement-v1'||p.executionDomain!==domain||!['issuer','nonce','digest','zkpProof','harmCheckSig'].every(k=>typeof p[k]==='string'&&p[k].length>0)||!Number.isSafeInteger(p.expiry)||p.expiry<=Math.floor(Date.now()/1000)||verify(p)!==true)throw Error('AUTHORIZATION_DENIED');
   const key=hash([domain,p.issuer,p.nonce]);
   if(db.prepare('SELECT 1 FROM receipts WHERE nonceKey=?').get(key))throw Error('NONCE_ALREADY_CONSUMED');
   const seq=state.seq+1,timestamp=Date.now(),id=hash([seq,key,p.digest,timestamp,state.head]);
   db.prepare('INSERT INTO receipts VALUES (?,?,?,?,?,?)').run(seq,key,p.digest,timestamp,state.head,id);
   db.exec('COMMIT');
   return {status:'VERIFIED_NOT_EXECUTED',seq,receiptRef:id};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {consume,inspect,close:()=>db.close()};
}
