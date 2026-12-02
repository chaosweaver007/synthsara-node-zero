pragma circom 2.1.6;
include "../node_modules/circomlib/circuits/poseidon.circom";
include "../node_modules/circomlib/circuits/bitify.circom";
template GrantParity() {
 signal input secret;
 signal input envelope[8];
 signal output auth;
 signal output nullifier;
 component a = Poseidon(10);
 a.inputs[0] <== 7;
 a.inputs[1] <== secret;
 for (var i=0;i<8;i++) { a.inputs[i+2] <== envelope[i]; }
 auth <== a.out;
 component n = Poseidon(5);
 n.inputs[0] <== 8;
 n.inputs[1] <== secret;
 n.inputs[2] <== envelope[0];
 n.inputs[3] <== envelope[2];
 n.inputs[4] <== envelope[1];
 nullifier <== n.out;
 component hi = Num2Bits(128);
 component lo = Num2Bits(128);
 hi.in <== envelope[3];
 lo.in <== envelope[4];
}
component main = GrantParity();
