CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    phone VARCHAR(20) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    user_commitment VARCHAR(78) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_commitment (user_commitment)
);

CREATE TABLE IF NOT EXISTS identity_applications (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    credential_type TINYINT NOT NULL,
    subject_payload JSON NOT NULL,
    status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
    reject_reason VARCHAR(512) NULL,
    credential_id_hash VARCHAR(78) NULL,
    credential_payload JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    INDEX idx_user_status (user_id, status)
);

CREATE TABLE IF NOT EXISTS credentials (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    credential_id_hash VARCHAR(78) NOT NULL UNIQUE,
    user_id BIGINT UNSIGNED NOT NULL,
    credential_type TINYINT NOT NULL,
    issuer_id VARCHAR(32) NOT NULL,
    issued_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    INDEX idx_user_type (user_id, credential_type)
);

CREATE TABLE IF NOT EXISTS challenges (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    wallet_address VARCHAR(128) NOT NULL,
    nonce VARCHAR(78) NOT NULL UNIQUE,
    used TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chain_verifications (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tx_hash VARCHAR(128) NOT NULL UNIQUE,
    wallet_address VARCHAR(128) NOT NULL,
    credential_type TINYINT NOT NULL,
    nullifier_hash VARCHAR(78) NOT NULL UNIQUE,
    issuer_hash VARCHAR(78) NOT NULL,
    block_number BIGINT NOT NULL,
    verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
