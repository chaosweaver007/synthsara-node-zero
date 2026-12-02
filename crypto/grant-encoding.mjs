// Candidate v0.1 wire encoding. No authorization or payment authority.
export const FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617n;
export const TAG=Object.freeze({identity:1n,action:2n,policy:3n,temporal:4n,leaf:5n,merkle:6n,auth:7n,nullifier:8n});
export function scalar(v,max=FIELD){
 if(typeof v!=='string'||!/^(0|[1-9][0-9]*)$/.test(v)||v.length>77)throw Error('NONCANONICAL_SCALAR');
 const n=BigInt(v);if(n>=max)throw Error('SCALAR_RANGE');return n;
}
export function digestLimbs(hex){
 if(typeof hex!=='string'||!/^[0-9a-f]{64}$/.test(hex))throw Error('NONCANONICAL_DIGEST');
 return [BigInt('0x'+hex.slice(0,32)),BigInt('0x'+hex.slice(32))];
}
export function encodeGrant(g){
 const keys=['grantId','executionDomain','scopeIndex','digest','issuedAt','expiresAt','policyDigest'];
 if(!g||Object.keys(g).length!==keys.length||!keys.every(k=>Object.hasOwn(g,k)))throw Error('GRANT_SCHEMA');
 const [hi,lo]=digestLimbs(g.digest);
 const issued=scalar(g.issuedAt,1n<<64n),expires=scalar(g.expiresAt,1n<<64n);
 if(issued>=expires)throw Error('INVALID_WINDOW');
 return Object.freeze([scalar(g.grantId),scalar(g.executionDomain),scalar(g.scopeIndex),hi,lo,issued,expires,scalar(g.policyDigest)]);
}
