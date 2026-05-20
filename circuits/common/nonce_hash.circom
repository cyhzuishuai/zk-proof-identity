pragma circom 2.0.0;

include "../../node_modules/circomlib/circuits/poseidon.circom";

// nonceHash = Poseidon(nonce, 0)
template NonceHash() {
    signal input nonce;
    signal input nonceHash;

    component h = Poseidon(2);
    h.inputs[0] <== nonce;
    h.inputs[1] <== 0;
    h.out === nonceHash;
}
