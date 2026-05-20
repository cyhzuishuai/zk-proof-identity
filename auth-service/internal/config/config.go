package config

import (
	"os"
	"strconv"
	"time"
)

type Config struct {
	Port              string
	MySQLDSN          string
	JWTSecret         string
	IssuerPrivateKey  string
	RPCURL            string
	DeploymentsPath   string
	ReviewDelay       time.Duration
	VerifyPortalURL   string
	SkipChainListener bool
}

func Load() Config {
	delayMs, _ := strconv.Atoi(getEnv("REVIEW_DELAY_MS", "2500"))
	skipChain, _ := strconv.ParseBool(getEnv("SKIP_CHAIN_LISTENER", "false"))
	return Config{
		Port:              getEnv("PORT", "8080"),
		MySQLDSN:          getEnv("MYSQL_DSN", "root@tcp(127.0.0.1:3306)/zk_identity?parseTime=true&charset=utf8mb4"),
		JWTSecret:         getEnv("JWT_SECRET", "dev-jwt-secret-change-me"),
		IssuerPrivateKey:  getEnv("ISSUER_PRIVATE_KEY", "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"),
		RPCURL:            getEnv("RPC_URL", "http://127.0.0.1:8545"),
		DeploymentsPath:   getEnv("DEPLOYMENTS_PATH", "../deployments.local.json"),
		ReviewDelay:       time.Duration(delayMs) * time.Millisecond,
		VerifyPortalURL:   getEnv("VERIFY_PORTAL_URL", "http://127.0.0.1:5174"),
		SkipChainListener: skipChain,
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
