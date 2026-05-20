package crypto_test

import (
	"math/big"
	"testing"

	zkcrypto "zk-identity/auth-service/internal/crypto"
)

func TestPoseidonMatchesCircomlibjs(t *testing.T) {
	// 向量来自: node circomlibjs buildPoseidon [1n,0n] 与 8 输入 credentialHash
	issuerPKH, err := zkcrypto.PoseidonHashInts(1, 0)
	if err != nil {
		t.Fatal(err)
	}
	wantIssuer := "18423194802802147121294641945063302532319431080857859605204660473644265519999"
	if issuerPKH.String() != wantIssuer {
		t.Fatalf("issuerPKH mismatch:\n got %s\nwant %s", issuerPKH, wantIssuer)
	}

	credHash, err := zkcrypto.CredentialHash(
		big.NewInt(12345),
		1,
		big.NewInt(67890),
		big.NewInt(1),
		1,
		1000,
		4600,
		big.NewInt(999),
	)
	if err != nil {
		t.Fatal(err)
	}
	wantCred := "8516088255344804179153007097136067076022072256141084037956934794239643285066"
	if credHash.String() != wantCred {
		t.Fatalf("credentialHash mismatch:\n got %s\nwant %s", credHash, wantCred)
	}
}
