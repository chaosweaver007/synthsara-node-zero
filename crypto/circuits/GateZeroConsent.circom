pragma circom 2.1.6;
include "../node_modules/circomlib/circuits/poseidon.circom";
include "../node_modules/circomlib/circuits/comparators.circom";

template GateZeroConsent() {
 signal input secret;
 signal input envelope[8];
 signal input root;
 signal input now;
 signal input siblings[20];
 signal input indices[20];
 signal output nullifier;

 component nonzero = IsZero();
 nonzero.in <== secret;
 nonzero.out === 0;

 component a = Poseidon(10);
 a.inputs[0] <== 7;
 a.inputs[1] <== secret;
 for (var i=0;i<8;i++) { a.inputs[i+2] <== envelope[i]; }

 component hi = Num2Bits(128);
 component lo = Num2Bits(128);
 hi.in <== envelope[3];
 lo.in <== envelope[4];

 component issued = Num2Bits(64);
 component expires = Num2Bits(64);
 component clock = Num2Bits(64);
 issued.in <== envelope[5];
 expires.in <== envelope[6];
 clock.in <== now;
 component started = LessEqThan(64);
 started.in[0] <== envelope[5];
 started.in[1] <== now;
 started.out === 1;
 component active = LessThan(64);
 active.in[0] <== now;
 active.in[1] <== envelope[6];
 active.out === 1;

 component leaf = Poseidon(4);
 leaf.inputs[0] <== 5;
 leaf.inputs[1] <== a.out;
 leaf.inputs[2] <== envelope[5];
 leaf.inputs[3] <== envelope[6];
 component occupied = IsZero();
 occupied.in <== leaf.out;
 occupied.out === 0;

 signal h[21];
 signal left[20];
 signal right[20];
 component nodes[20];
 h[0] <== leaf.out;
 for(var j=0;j<20;j++){
  indices[j]*(1-indices[j]) === 0;
  left[j] <== h[j]+indices[j]*(siblings[j]-h[j]);
  right[j] <== siblings[j]+indices[j]*(h[j]-siblings[j]);
  nodes[j] = Poseidon(3);
  nodes[j].inputs[0] <== 6;
  nodes[j].inputs[1] <== left[j];
  nodes[j].inputs[2] <== right[j];
  h[j+1] <== nodes[j].out;
 }
 h[20] === root;

 component n = Poseidon(5);
 n.inputs[0] <== 8;
 n.inputs[1] <== secret;
 n.inputs[2] <== envelope[0];
 n.inputs[3] <== envelope[2];
 n.inputs[4] <== envelope[1];
 nullifier <== n.out;
}
// Candidate public statement. Verifier must bind envelope to the actual action,
// authenticate the current root and clock, and atomically consume nullifier.
component main {public [root,now,envelope]} = GateZeroConsent();
