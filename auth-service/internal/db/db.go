package db

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	_ "github.com/go-sql-driver/mysql"
)

func Open(dsn string) (*sql.DB, error) {
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, err
	}
	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("mysql ping: %w", err)
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	return db, nil
}

func migrationSQL() (string, error) {
	candidates := []string{
		"migrations/001_init.sql",
		filepath.Join("auth-service", "migrations", "001_init.sql"),
	}
	for _, p := range candidates {
		raw, err := os.ReadFile(p)
		if err == nil {
			return string(raw), nil
		}
	}
	return "", fmt.Errorf("未找到 migrations/001_init.sql，请在 auth-service 目录下启动")
}

func Migrate(db *sql.DB) error {
	raw, err := migrationSQL()
	if err != nil {
		return err
	}
	for _, stmt := range strings.Split(raw, ";") {
		stmt = strings.TrimSpace(stmt)
		if stmt == "" {
			continue
		}
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migrate: %w", err)
		}
	}
	return nil
}
