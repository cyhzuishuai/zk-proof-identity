package chain

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"math/big"
	"os"
	"strings"

	"github.com/ethereum/go-ethereum"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethclient"

	"zk-identity/auth-service/internal/config"
)

// CredentialVerified(address indexed user, uint256 indexed credentialType, uint256 indexed nullifierHash, bytes32 issuerHash, uint256 timestamp)
var credentialVerifiedTopic = crypto.Keccak256Hash([]byte("CredentialVerified(address,uint256,uint256,bytes32,uint256)"))

type Listener struct {
	db  *sql.DB
	cfg config.Config
}

func Start(db *sql.DB, cfg config.Config) {
	if cfg.SkipChainListener {
		log.Println("[chain] SKIP_CHAIN_LISTENER=true，跳过链上监听")
		return
	}
	l := &Listener{db: db, cfg: cfg}
	go l.run()
}

func (l *Listener) run() {
	addr, err := l.loadVerifierAddress()
	if err != nil {
		log.Printf("[chain] %v", err)
		return
	}

	client, err := ethclient.Dial(l.cfg.RPCURL)
	if err != nil {
		log.Printf("[chain] 连接 RPC 失败: %v", err)
		return
	}

	query := ethereum.FilterQuery{
		Addresses: []common.Address{common.HexToAddress(addr)},
		Topics:    [][]common.Hash{{credentialVerifiedTopic}},
	}

	logs := make(chan types.Log)
	sub, err := client.SubscribeFilterLogs(context.Background(), query, logs)
	if err != nil {
		log.Printf("[chain] 订阅事件失败（链可能未启动）: %v", err)
		return
	}

	log.Printf("[chain] 监听 CredentialVerified @ %s", addr)
	for {
		select {
		case err := <-sub.Err():
			log.Printf("[chain] 订阅中断: %v", err)
			return
		case ev := <-logs:
			l.handleLog(ev)
		}
	}
}

func (l *Listener) loadVerifierAddress() (string, error) {
	paths := []string{l.cfg.DeploymentsPath, "deployments.local.json", "../deployments.local.json"}
	for _, p := range paths {
		raw, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		var dep struct {
			CredentialVerifier string `json:"credentialVerifier"`
		}
		if err := json.Unmarshal(raw, &dep); err != nil {
			continue
		}
		if dep.CredentialVerifier != "" {
			return dep.CredentialVerifier, nil
		}
	}
	return "", errNotFound("deployments.local.json 中无 credentialVerifier")
}

type simpleError string

func (e simpleError) Error() string { return string(e) }
func errNotFound(msg string) error  { return simpleError(msg) }

func (l *Listener) handleLog(ev types.Log) {
	if len(ev.Topics) < 4 {
		return
	}
	user := common.BytesToAddress(ev.Topics[1].Bytes()[12:])
	credentialType := new(big.Int).SetBytes(ev.Topics[2].Bytes())
	nullifierHash := new(big.Int).SetBytes(ev.Topics[3].Bytes())
	var issuerHash string
	if len(ev.Data) >= 32 {
		issuerHash = "0x" + common.Bytes2Hex(ev.Data[:32])
	}

	_, err := l.db.Exec(`
		INSERT INTO chain_verifications (tx_hash, wallet_address, credential_type, nullifier_hash, issuer_hash, block_number)
		VALUES (?, ?, ?, ?, ?, ?)
	`, ev.TxHash.Hex(), strings.ToLower(user.Hex()), credentialType.Int64(), nullifierHash.String(), issuerHash, ev.BlockNumber)
	if err != nil {
		log.Printf("[chain] 记录验证事件失败: %v", err)
		return
	}
	log.Printf("[chain] CredentialVerified user=%s type=%s tx=%s", user.Hex(), credentialType, ev.TxHash.Hex())
}
