pragma circom 2.0.0;

include "../node_modules/circomlib/circuits/poseidon.circom";

// 证明：知晓 (secret, salt) 使得 Poseidon(secret,salt)=commitment，
// 且 Poseidon(commitment,nonce)=sessionHash（nonce 参与约束，防重放）
template IdentityAuth() {
    signal input commitment;
    signal input sessionHash;

    signal input secret;
    signal input salt;
    signal input nonce;

    component commitmentHasher = Poseidon(2);
    commitmentHasher.inputs[0] <== secret;
    commitmentHasher.inputs[1] <== salt;
    commitmentHasher.out === commitment;

    component sessionHasher = Poseidon(2);
    sessionHasher.inputs[0] <== commitment;
    sessionHasher.inputs[1] <== nonce;
    sessionHasher.out === sessionHash;
}

component main {public [commitment, sessionHash]} = IdentityAuth();
