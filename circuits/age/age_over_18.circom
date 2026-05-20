pragma circom 2.0.0;

include "../common/user_commitment.circom";
include "../common/nullifier.circom";
include "../common/nonce_hash.circom";
include "../common/date_compare.circom";
include "../common/credential_hash.circom";

// AGE_OVER_18 = 1
template AgeOver18() {
    signal input userCommitment;
    signal input nullifierHash;
    signal input credentialType;
    signal input issuerPublicKeyHash;
    signal input nonceHash;
    signal input credentialHash;
    signal input adultThresholdDate;

    signal input secret;
    signal input birthDate;
    signal input credentialId;
    signal input salt;
    signal input issuerId;
    signal input issuedAt;
    signal input expiresAt;
    signal input nonce;
    signal input appId;
    signal input actionId;

    component uc = UserCommitment();
    uc.secret <== secret;
    uc.userCommitment <== userCommitment;

    component ch = CredentialHash8();
    ch.credentialId <== credentialId;
    ch.credentialType <== credentialType;
    ch.userCommitment <== userCommitment;
    ch.subjectHash <== birthDate;
    ch.issuerId <== issuerId;
    ch.issuedAt <== issuedAt;
    ch.expiresAt <== expiresAt;
    ch.salt <== salt;
    ch.credentialHash <== credentialHash;

    component nh = NullifierHash();
    nh.secret <== secret;
    nh.appId <== appId;
    nh.actionId <== actionId;
    nh.credentialType <== credentialType;
    nh.nullifierHash <== nullifierHash;

    component nn = NonceHash();
    nn.nonce <== nonce;
    nn.nonceHash <== nonceHash;

    component age = DateLessEq();
    age.a <== birthDate;
    age.b <== adultThresholdDate;

    // issuerPublicKeyHash = Poseidon(issuerId, 0)
    component iph = Poseidon(2);
    iph.inputs[0] <== issuerId;
    iph.inputs[1] <== 0;
    iph.out === issuerPublicKeyHash;

    credentialType === 1;
}

component main {public [
    userCommitment,
    nullifierHash,
    credentialType,
    issuerPublicKeyHash,
    nonceHash,
    credentialHash,
    adultThresholdDate
]} = AgeOver18();
