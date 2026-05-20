package main

import (
	"log"

	"github.com/gin-gonic/gin"

	"zk-identity/auth-service/internal/chain"
	"zk-identity/auth-service/internal/config"
	"zk-identity/auth-service/internal/db"
	"zk-identity/auth-service/internal/handler"
	"zk-identity/auth-service/internal/issuer"
	"zk-identity/auth-service/internal/service"
)

func main() {
	cfg := config.Load()

	sqlDB, err := db.Open(cfg.MySQLDSN)
	if err != nil {
		log.Fatalf("mysql: %v", err)
	}
	defer sqlDB.Close()

	if err := db.Migrate(sqlDB); err != nil {
		log.Fatalf("migrate: %v", err)
	}

	issuerSvc := issuer.NewService(cfg.IssuerPrivateKey)
	review := &service.ReviewService{DB: sqlDB, Issuer: issuerSvc, Cfg: cfg}
	api := &handler.API{DB: sqlDB, Cfg: cfg, Review: review}

	chain.Start(sqlDB, cfg)

	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(gin.Recovery(), gin.Logger())
	handler.RegisterRoutes(r, api)

	log.Printf("Auth API (Go) http://127.0.0.1:%s", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatal(err)
	}
}
