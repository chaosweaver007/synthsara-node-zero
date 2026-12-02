import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {spawn} from 'node:child_process';
import {openWitness} from '../ledger/witness.mjs';
const zero={seq:0,head:'0'.repeat(64)};
const p={version:'settlement-v1',executionDomain:'test',issuer:'fixture',nonce:'n',digest:'d',expiry:4102444800,zkpProof:'fixture',harmCheckSig:'fixture'};
function setup(t){const dir=mkdtempSync(join(tmpdir(),'witness-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'ledger.db');}
const opts={domain:'test',verify:()=>true,checkpoint:()=>zero};
test('replay and digest mutation denied after restart',t=>{const path=setup(t);let w=openWitness(path,opts);w.consume(p);w.close();w=openWitness(path,opts);try{assert.throws(()=>w.consume(p),/NONCE_ALREADY_CONSUMED/);assert.throws(()=>w.consume({...p,digest:'changed'}),/NONCE_ALREADY_CONSUMED/);assert.equal(w.inspect().seq,1);}finally{w.close();}});
test('ten independent processes consume exactly once',async t=>{const path=setup(t);openWitness(path,opts).close();const source=`import {openWitness} from './ledger/witness.mjs';const w=openWitness(process.argv[1],{domain:'test',verify:()=>true,checkpoint:()=>({seq:0,head:'0'.repeat(64)})});try{w.consume(${JSON.stringify(p)});console.log('accepted')}catch(e){console.log(e.message)}finally{w.close()}`;const results=await Promise.all(Array.from({length:10},()=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,['--input-type=module','-e',source,path]);let out='';child.stdout.on('data',d=>out+=d);child.on('error',reject);child.on('close',code=>code===0?resolve(out.trim()):reject(Error('child '+code)));})));assert.equal(results.filter(x=>x==='accepted').length,1);assert.equal(results.filter(x=>x==='NONCE_ALREADY_CONSUMED').length,9);});
test('corruption and anchored truncation halt execution',t=>{const path=setup(t);let w=openWitness(path,opts);w.consume(p);const anchor=w.inspect();w.close();const db=new DatabaseSync(path);db.exec("UPDATE receipts SET digest='tampered'");w=openWitness(path,{...opts,checkpoint:()=>anchor});assert.throws(()=>w.consume({...p,nonce:'next'}),/CHAIN_CORRUPT/);db.exec('DELETE FROM receipts');assert.throws(()=>w.consume(p),/CHECKPOINT_MISMATCH/);w.close();db.close();});
test('denied verification leaves no receipt',t=>{const w=openWitness(setup(t),{...opts,verify:()=>false});try{assert.throws(()=>w.consume(p),/AUTHORIZATION_DENIED/);assert.equal(w.inspect().seq,0);}finally{w.close();}});
