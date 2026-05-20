package crypto

import (
	"fmt"
	"math/big"

	poseidon "github.com/iden3/go-iden3-crypto/poseidon"
)

// PoseidonHash 与 circomlibjs / 电路 Poseidon 一致（BN254）
func PoseidonHash(inputs []*big.Int) (*big.Int, error) {
	if len(inputs) == 0 {
		return nil, fmt.Errorf("poseidon: empty inputs")
	}
	return poseidon.Hash(inputs)
}

func PoseidonHashInts(vals ...int64) (*big.Int, error) {
	inputs := make([]*big.Int, len(vals))
	for i, v := range vals {
		inputs[i] = big.NewInt(v)
	}
	return PoseidonHash(inputs)
}

func PoseidonHashBig(vals ...*big.Int) (*big.Int, error) {
	return PoseidonHash(vals)
}
