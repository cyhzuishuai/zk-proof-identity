pragma circom 2.0.0;

include "../../node_modules/circomlib/circuits/poseidon.circom";

// nullifierHash = Poseidon(secret, appId, actionId, credentialType)
template NullifierHash() {
    signal input secret;
    signal input appId;
    signal input actionId;
    signal input credentialType;
    signal input nullifierHash;

    component h = Poseidon(4);
    h.inputs[0] <== secret;
    h.inputs[1] <== appId;
    h.inputs[2] <== actionId;
    h.inputs[3] <== credentialType;
    h.out === nullifierHash;
}
