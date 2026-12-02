import {buildPoseidon} from 'circomlibjs';
import {scalar,encodeGrant,TAG} from './grant-encoding.mjs';
const poseidon=await buildPoseidon();
const hash=inputs=>poseidon.F.toObject(poseidon(inputs)).toString();
function secretScalar(secret){const s=scalar(secret);if(s===0n)throw Error('ZERO_SECRET');return s;}
export function deriveGrantAuth(secret,grant){
 const s=secretScalar(secret),e=encodeGrant(grant);
 return hash([TAG.auth,s,...e]);
}
export function deriveActionNullifier(secret,grant){
 const s=secretScalar(secret),[g,d,i]=encodeGrant(grant);
 return hash([TAG.nullifier,s,g,i,d]);
}
