package crypto

import (
	"crypto/rand"
	"math/big"
)

const (
	CredentialTypeAgeOver18       = 1
	DefaultIssuerID         int64 = 1
	CredentialTTLSeconds    int64 = 3600
)

// UserCommitment = Poseidon(secret, 0)
func UserCommitment(secret *big.Int) (*big.Int, error) {
	return PoseidonHashBig(secret, big.NewInt(0))
}

// IssuerPublicKeyHash = Poseidon(issuerId, 0)
func IssuerPublicKeyHash(issuerID int64) (*big.Int, error) {
	return PoseidonHashInts(issuerID, 0)
}

// CredentialHash = Poseidon(credentialId, type, userCommitment, subjectHash, issuerId, issuedAt, expiresAt, salt)
func CredentialHash(
	credentialID *big.Int,
	credentialType int64,
	userCommitment *big.Int,
	subjectHash *big.Int,
	issuerID int64,
	issuedAt int64,
	expiresAt int64,
	salt *big.Int,
) (*big.Int, error) {
	return PoseidonHashBig(
		credentialID,
		big.NewInt(credentialType),
		userCommitment,
		subjectHash,
		big.NewInt(issuerID),
		big.NewInt(issuedAt),
		big.NewInt(expiresAt),
		salt,
	)
}

// RandomFieldElement 与 TS randomSecret 一致：31 随机字节 + 1
func RandomFieldElement() (*big.Int, error) {
	buf := make([]byte, 31)
	if _, err := rand.Read(buf); err != nil {
		return nil, err
	}
	v := new(big.Int).SetBytes(buf)
	return v.Add(v, big.NewInt(1)), nil
}

func BuildCredentialTimestamps(nowUnix int64) (issuedAt, expiresAt int64) {
	return nowUnix, nowUnix + CredentialTTLSeconds
}
