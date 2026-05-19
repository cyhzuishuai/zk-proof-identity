// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "poseidon-solidity/PoseidonT3.sol";

interface IVerifier {
    function verifyProof(
        uint256[2] calldata _pA,
        uint256[2][2] calldata _pB,
        uint256[2] calldata _pC,
        uint256[2] calldata _pubSignals
    ) external view returns (bool);
}

/// @title 链上身份认证（无后端：nonce 由合约发放）
contract IdentityAuth {
    IVerifier public immutable verifier;

    mapping(address => uint256) public commitments;
    mapping(address => uint256) public pendingNonce;
    mapping(bytes32 => bool) public usedNonces;

    event Registered(address indexed user, uint256 commitment);
    event NonceIssued(address indexed user, uint256 nonce);
    event Authenticated(address indexed user, bytes32 indexed nonceHash);
    event AuthenticationFailed(address indexed user, bytes32 indexed nonceHash);

    error AlreadyRegistered();
    error NotRegistered();
    error NoPendingNonce();
    error InvalidNonce();
    error NonceAlreadyUsed();
    error CommitmentMismatch();
    error SessionHashMismatch();
    error ProofInvalid();

    constructor(address verifierAddress) {
        require(verifierAddress != address(0), "verifier required");
        verifier = IVerifier(verifierAddress);
    }

    /// @notice 注册身份承诺（仅上链 commitment）
    function register(uint256 commitment) external {
        if (commitments[msg.sender] != 0) revert AlreadyRegistered();
        require(commitment != 0, "zero commitment");
        commitments[msg.sender] = commitment;
        emit Registered(msg.sender, commitment);
    }

    /// @notice 申请本次认证挑战值（替代后端 nonce 服务）
    function requestNonce() external returns (uint256 nonce) {
        if (commitments[msg.sender] == 0) revert NotRegistered();

        nonce = uint256(
            keccak256(
                abi.encodePacked(
                    block.prevrandao,
                    block.timestamp,
                    msg.sender,
                    block.number,
                    gasleft()
                )
            )
        );
        require(nonce != 0, "zero nonce");
        pendingNonce[msg.sender] = nonce;
        emit NonceIssued(msg.sender, nonce);
    }

    /// @notice 提交 zk-SNARK 证明完成认证
    /// @param publicSignals [commitment, sessionHash]
    function authenticate(
        uint256[2] calldata a,
        uint256[2][2] calldata b,
        uint256[2] calldata c,
        uint256[2] calldata publicSignals,
        uint256 nonce
    ) external returns (bool) {
        if (commitments[msg.sender] == 0) revert NotRegistered();
        if (pendingNonce[msg.sender] == 0) revert NoPendingNonce();
        if (pendingNonce[msg.sender] != nonce) revert InvalidNonce();

        bytes32 nonceHash = keccak256(abi.encodePacked(nonce));
        if (usedNonces[nonceHash]) revert NonceAlreadyUsed();

        if (publicSignals[0] != commitments[msg.sender]) {
            revert CommitmentMismatch();
        }

        uint256 expectedSession = PoseidonT3.hash(
            [publicSignals[0], nonce]
        );
        if (publicSignals[1] != expectedSession) {
            revert SessionHashMismatch();
        }

        bool valid = verifier.verifyProof(a, b, c, publicSignals);
        if (!valid) {
            emit AuthenticationFailed(msg.sender, nonceHash);
            revert ProofInvalid();
        }

        usedNonces[nonceHash] = true;
        delete pendingNonce[msg.sender];

        emit Authenticated(msg.sender, nonceHash);
        return true;
    }

    function getCommitment(address user) external view returns (uint256) {
        return commitments[user];
    }
}
