package issuer

import (
	"encoding/hex"
	"fmt"
	"math/big"
	"time"

	gethcrypto "github.com/ethereum/go-ethereum/accounts"
	"github.com/ethereum/go-ethereum/crypto"

	zkcrypto "zk-identity/auth-service/internal/crypto"
)

const defaultIssuerPrivateKey = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"

type AgeCredential struct {
	CredentialID        string                 `json:"credentialId"`
	CredentialType      int                    `json:"credentialType"`
	UserCommitment      string                 `json:"userCommitment"`
	IssuerID            string                 `json:"issuerId"`
	IssuedAt            int64                  `json:"issuedAt"`
	ExpiresAt           int64                  `json:"expiresAt"`
	Salt                string                 `json:"salt"`
	CredentialSubject   map[string]interface{} `json:"credentialSubject"`
	CredentialHash      string                 `json:"credentialHash"`
	IssuerPublicKeyHash string                 `json:"issuerPublicKeyHash"`
	Signature           string                 `json:"signature"`
}

type IssueResult struct {
	Credential         AgeCredential
	AdultThresholdDate int
	TTLSeconds         int
}

type Service struct {
	PrivateKeyHex string
}

func NewService(privateKeyHex string) *Service {
	if privateKeyHex == "" {
		privateKeyHex = defaultIssuerPrivateKey
	}
	return &Service{PrivateKeyHex: privateKeyHex}
}

func AdultThresholdDate(ref time.Time) int {
	t := ref.AddDate(-18, 0, 0)
	return t.Year()*10000 + int(t.Month())*100 + t.Day()
}

func (s *Service) IssueAgeCredential(userCommitmentStr string, birthDate int) (*IssueResult, error) {
	userCommitment, ok := new(big.Int).SetString(userCommitmentStr, 10)
	if !ok {
		return nil, fmt.Errorf("userCommitment 无效")
	}

	threshold := AdultThresholdDate(time.Now())
	if birthDate > threshold {
		return nil, fmt.Errorf("未满 18 岁，无法签发年龄凭证")
	}

	credentialID, err := zkcrypto.RandomFieldElement()
	if err != nil {
		return nil, err
	}
	salt, err := zkcrypto.RandomFieldElement()
	if err != nil {
		return nil, err
	}

	nowUnix := time.Now().Unix()
	issuedAt, expiresAt := zkcrypto.BuildCredentialTimestamps(nowUnix)
	subjectHash := big.NewInt(int64(birthDate))

	credentialHash, err := zkcrypto.CredentialHash(
		credentialID,
		zkcrypto.CredentialTypeAgeOver18,
		userCommitment,
		subjectHash,
		zkcrypto.DefaultIssuerID,
		issuedAt,
		expiresAt,
		salt,
	)
	if err != nil {
		return nil, err
	}

	issuerPKHash, err := zkcrypto.IssuerPublicKeyHash(zkcrypto.DefaultIssuerID)
	if err != nil {
		return nil, err
	}

	signature, err := s.signCredentialHash(credentialHash)
	if err != nil {
		return nil, err
	}

	cred := AgeCredential{
		CredentialID:        credentialID.String(),
		CredentialType:      zkcrypto.CredentialTypeAgeOver18,
		UserCommitment:      userCommitment.String(),
		IssuerID:            fmt.Sprintf("%d", zkcrypto.DefaultIssuerID),
		IssuedAt:            issuedAt,
		ExpiresAt:           expiresAt,
		Salt:                salt.String(),
		CredentialSubject:   map[string]interface{}{"birthDate": birthDate},
		CredentialHash:      credentialHash.String(),
		IssuerPublicKeyHash: issuerPKHash.String(),
		Signature:           signature,
	}

	return &IssueResult{
		Credential:         cred,
		AdultThresholdDate: threshold,
		TTLSeconds:         int(zkcrypto.CredentialTTLSeconds),
	}, nil
}

func (s *Service) Issue(credentialType int, userCommitment string, subject map[string]interface{}) (*IssueResult, error) {
	switch credentialType {
	case zkcrypto.CredentialTypeAgeOver18:
		birthDate, err := parseBirthDate(subject)
		if err != nil {
			return nil, err
		}
		return s.IssueAgeCredential(userCommitment, birthDate)
	case 2, 3:
		return nil, fmt.Errorf("学生/驾驶凭证链上电路尚未接入，暂仅支持年龄凭证签发")
	default:
		return nil, fmt.Errorf("未知 credentialType")
	}
}

func parseBirthDate(subject map[string]interface{}) (int, error) {
	v, ok := subject["birthDate"]
	if !ok {
		return 0, fmt.Errorf("birthDate 必填")
	}
	switch n := v.(type) {
	case float64:
		return int(n), nil
	case int:
		return n, nil
	case int64:
		return int(n), nil
	default:
		return 0, fmt.Errorf("birthDate 格式无效")
	}
}

// signCredentialHash 与 ethers wallet.signMessage(credentialHash.toString()) 一致
func (s *Service) signCredentialHash(credentialHash *big.Int) (string, error) {
	keyHex := s.PrivateKeyHex
	if len(keyHex) > 2 && keyHex[:2] == "0x" {
		keyHex = keyHex[2:]
	}
	privKey, err := crypto.HexToECDSA(keyHex)
	if err != nil {
		return "", fmt.Errorf("issuer 私钥无效: %w", err)
	}

	msg := []byte(credentialHash.String())
	hash := gethcrypto.TextHash(msg)
	sig, err := crypto.Sign(hash, privKey)
	if err != nil {
		return "", err
	}
	if sig[64] < 27 {
		sig[64] += 27
	}
	return "0x" + hex.EncodeToString(sig), nil
}
