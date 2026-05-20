pragma circom 2.0.0;

include "../../node_modules/circomlib/circuits/poseidon.circom";

// 8 元 credentialHash（年龄凭证 subjectHash = birthDate）
template CredentialHash8() {
    signal input credentialId;
    signal input credentialType;
    signal input userCommitment;
    signal input subjectHash;
    signal input issuerId;
    signal input issuedAt;
    signal input expiresAt;
    signal input salt;
    signal input credentialHash;

    component h = Poseidon(8);
    h.inputs[0] <== credentialId;
    h.inputs[1] <== credentialType;
    h.inputs[2] <== userCommitment;
    h.inputs[3] <== subjectHash;
    h.inputs[4] <== issuerId;
    h.inputs[5] <== issuedAt;
    h.inputs[6] <== expiresAt;
    h.inputs[7] <== salt;
    h.out === credentialHash;
}
