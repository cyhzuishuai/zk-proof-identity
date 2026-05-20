package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"

	"zk-identity/auth-service/internal/config"
	"zk-identity/auth-service/internal/issuer"
)

type ReviewService struct {
	DB     *sql.DB
	Issuer *issuer.Service
	Cfg    config.Config
}

func (s *ReviewService) RunReview(ctx context.Context, applicationID uint64) {
	time.Sleep(s.Cfg.ReviewDelay)

	var userID uint64
	var credType int
	var subjectRaw []byte
	var userCommitment string

	err := s.DB.QueryRowContext(ctx, `
		SELECT a.user_id, a.credential_type, a.subject_payload, u.user_commitment
		FROM identity_applications a
		JOIN users u ON u.id = a.user_id
		WHERE a.id = ? AND a.status = 'PENDING'
	`, applicationID).Scan(&userID, &credType, &subjectRaw, &userCommitment)
	if err != nil {
		return
	}

	var subject map[string]interface{}
	_ = json.Unmarshal(subjectRaw, &subject)

	if err := ValidateSubject(credType, subject); err != nil {
		s.reject(applicationID, err.Error())
		return
	}

	issueResp, err := s.Issuer.Issue(credType, userCommitment, subject)
	if err != nil {
		s.reject(applicationID, err.Error())
		return
	}

	cred := issueResp.Credential
	credHash := cred.CredentialHash
	if credHash == "" {
		s.reject(applicationID, "签发结果缺少 credentialHash")
		return
	}

	credBytes, _ := json.Marshal(cred)
	var credMap map[string]interface{}
	_ = json.Unmarshal(credBytes, &credMap)

	credPayload, _ := json.Marshal(map[string]interface{}{
		"credential":         credMap,
		"adultThresholdDate": issueResp.AdultThresholdDate,
		"ttlSeconds":         issueResp.TTLSeconds,
	})

	tx, err := s.DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT INTO credentials (credential_id_hash, user_id, credential_type, issuer_id, issued_at, expires_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`, credHash, userID, credType, cred.IssuerID, cred.IssuedAt, cred.ExpiresAt)
	if err != nil {
		s.reject(applicationID, "写入凭证索引失败")
		return
	}

	_, err = tx.Exec(`
		UPDATE identity_applications
		SET status = 'APPROVED', reject_reason = NULL, credential_id_hash = ?,
		    credential_payload = ?, subject_payload = JSON_OBJECT('redacted', true),
		    reviewed_at = NOW()
		WHERE id = ?
	`, credHash, credPayload, applicationID)
	if err != nil {
		return
	}
	_ = tx.Commit()
}

func (s *ReviewService) reject(applicationID uint64, reason string) {
	_, _ = s.DB.Exec(`
		UPDATE identity_applications
		SET status = 'REJECTED', reject_reason = ?, subject_payload = JSON_OBJECT('redacted', true), reviewed_at = NOW()
		WHERE id = ?
	`, reason, applicationID)
}

func CredentialTypeLabel(t int) string {
	switch t {
	case 1:
		return "AGE_OVER_18"
	case 2:
		return "STUDENT_IDENTITY"
	case 3:
		return "DRIVING_LICENSE"
	default:
		return "TYPE_UNKNOWN"
	}
}
