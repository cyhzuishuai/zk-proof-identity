pragma circom 2.0.0;

include "../../node_modules/circomlib/circuits/poseidon.circom";

// Poseidon(secret, 0) === userCommitment
template UserCommitment() {
    signal input secret;
    signal input userCommitment;

    component h = Poseidon(2);
    h.inputs[0] <== secret;
    h.inputs[1] <== 0;
    h.out === userCommitment;
}
