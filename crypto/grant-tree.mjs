import {buildPoseidon} from 'circomlibjs';
import {scalar,encodeGrant,TAG} from './grant-encoding.mjs';
import {deriveGrantAuth} from './grant-auth.mjs';
const poseidon=await buildPoseidon();
const hash=a=>poseidon.F.toObject(poseidon(a)).toString();
export const DEPTH=20;
const capacity=2**DEPTH;
const parent=(l,r)=>hash([TAG.merkle,scalar(l),scalar(r)]);
const empty=['0'];
for(let i=0;i<DEPTH;i++)empty.push(parent(empty[i],empty[i]));
function index(i){if(!Number.isSafeInteger(i)||i<0||i>=capacity)throw Error('INDEX_RANGE');return i;}
export function grantLeaf(secret,grant){
 const e=encodeGrant(grant);
 return hash([TAG.leaf,scalar(deriveGrantAuth(secret,grant)),e[5],e[6]]);
}
export function verifyMembership(leaf,proof,root){
 try{
  scalar(leaf);scalar(root);
  if(leaf==='0'||!Array.isArray(proof?.siblings)||!Array.isArray(proof?.indices)||proof.siblings.length!==DEPTH||proof.indices.length!==DEPTH)return false;
  let h=leaf;
  for(let i=0;i<DEPTH;i++){
   const b=proof.indices[i],s=proof.siblings[i];scalar(s);
   if(b!==0&&b!==1)return false;
   h=b===0?parent(h,s):parent(s,h);
  }
  return h===root;
 }catch{return false;}
}
// In-memory reference only. Root publication and grant issuance require separate authority.
export class GrantTree{
 #levels=Array.from({length:DEPTH+1},()=>new Map());
 #get(level,i){return this.#levels[level].get(i)??empty[level];}
 get root(){return this.#get(DEPTH,0);}
 set(i,leaf){
  index(i);scalar(leaf);
  for(let level=0;level<=DEPTH;level++){
   if(leaf===empty[level])this.#levels[level].delete(i);else this.#levels[level].set(i,leaf);
   if(level===DEPTH)break;
   const sibling=this.#get(level,i^1);
   leaf=i%2===0?parent(leaf,sibling):parent(sibling,leaf);
   i=Math.floor(i/2);
  }
  return this.root;
 }
 proof(i){
  index(i);const siblings=[],indices=[];
  for(let level=0;level<DEPTH;level++){
   siblings.push(this.#get(level,i^1));indices.push(i%2);i=Math.floor(i/2);
  }
  return {siblings,indices};
 }
}
