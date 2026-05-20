// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title 可信 Issuer 注册表
contract IssuerRegistry {
    address public owner;
    mapping(bytes32 => bool) public trustedIssuers;

    event IssuerAdded(bytes32 indexed issuerHash);
    event IssuerRemoved(bytes32 indexed issuerHash);

    error NotOwner();

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function addIssuer(bytes32 issuerHash) external onlyOwner {
        trustedIssuers[issuerHash] = true;
        emit IssuerAdded(issuerHash);
    }

    function removeIssuer(bytes32 issuerHash) external onlyOwner {
        trustedIssuers[issuerHash] = false;
        emit IssuerRemoved(issuerHash);
    }

    function isTrusted(bytes32 issuerHash) external view returns (bool) {
        return trustedIssuers[issuerHash];
    }
}
