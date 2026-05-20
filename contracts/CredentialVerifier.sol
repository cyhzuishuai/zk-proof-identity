// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "poseidon-solidity/PoseidonT3.sol";
import "./IssuerRegistry.sol";

interface IGroth16Verifier {
    function verifyProof(
        uint256[2] calldata _pA,
        uint256[2][2] calldata _pB,
        uint256[2] calldata _pC,
        uint256[7] calldata _pubSignals
    ) external view returns (bool);
}

/// @title 凭证 zk 证明链上验证（年龄 / 学生 / 驾驶共用 Verifier）
contract CredentialVerifier {
    IGroth16Verifier public immutable verifier;
    IssuerRegistry public immutable issuerRegistry;

    mapping(uint256 => bool) public usedNullifiers;
    mapping(uint256 => bool) public usedNonceHashes;
    mapping(address => mapping(uint256 => bool)) public verifiedCredentials;

    event CredentialVerified(
        address indexed user,
        uint256 indexed credentialType,
        uint256 indexed nullifierHash,
        bytes32 issuerHash,
        uint256 timestamp
    );

    error UntrustedIssuer();
    error NullifierAlreadyUsed();
    error NonceAlreadyUsed();
    error NonceMismatch();
    error InvalidProof();

    constructor(address verifierAddress, address issuerRegistryAddress) {
        require(verifierAddress != address(0), "verifier required");
        require(issuerRegistryAddress != address(0), "registry required");
        verifier = IGroth16Verifier(verifierAddress);
        issuerRegistry = IssuerRegistry(issuerRegistryAddress);
    }

    /// @param publicSignals [userCommitment, nullifierHash, credentialType, issuerPublicKeyHash, nonceHash, credentialHash, adultThresholdDate]
    function verifyCredential(
        uint256[2] calldata a,
        uint256[2][2] calldata b,
        uint256[2] calldata c,
        uint256[7] calldata publicSignals,
        uint256 nonce
    ) external {
        uint256 nullifierHash = publicSignals[1];
        uint256 credentialType = publicSignals[2];
        bytes32 issuerHash = bytes32(publicSignals[3]);
        uint256 nonceHash = publicSignals[4];

        if (!issuerRegistry.trustedIssuers(issuerHash)) revert UntrustedIssuer();
        if (usedNullifiers[nullifierHash]) revert NullifierAlreadyUsed();
        if (usedNonceHashes[nonceHash]) revert NonceAlreadyUsed();

        uint256 expectedNonceHash = PoseidonT3.hash([nonce, 0]);
        if (nonceHash != expectedNonceHash) revert NonceMismatch();

        if (!verifier.verifyProof(a, b, c, publicSignals)) revert InvalidProof();

        usedNullifiers[nullifierHash] = true;
        usedNonceHashes[nonceHash] = true;
        verifiedCredentials[msg.sender][credentialType] = true;

        emit CredentialVerified(
            msg.sender,
            credentialType,
            nullifierHash,
            issuerHash,
            block.timestamp
        );
    }
}
