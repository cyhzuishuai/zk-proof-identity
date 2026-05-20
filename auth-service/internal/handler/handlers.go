package handler

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"math/big"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"

	"zk-identity/auth-service/internal/config"
	"zk-identity/auth-service/internal/middleware"
	"zk-identity/auth-service/internal/service"
)

var phoneRe = regexp.MustCompile(`^1\d{10}$`)

type API struct {
	DB     *sql.DB
	Cfg    config.Config
	Review *service.ReviewService
}

type registerReq struct {
	Phone          string `json:"phone"`
	Password       string `json:"password"`
	UserCommitment string `json:"userCommitment"`
}

type loginReq struct {
	Phone    string `json:"phone"`
	Password string `json:"password"`
}

type applicationReq struct {
	CredentialType int                    `json:"credentialType"`
	Subject        map[string]interface{} `json:"subject"`
}

func (a *API) Register(c *gin.Context) {
	var req registerReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求格式无效"})
		return
	}
	if !phoneRe.MatchString(req.Phone) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "手机号格式无效"})
		return
	}
	if len(req.Password) < 6 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "密码至少 6 位"})
		return
	}
	if req.UserCommitment == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "userCommitment 必填"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), 12)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "注册失败"})
		return
	}

	res, err := a.DB.Exec(
		`INSERT INTO users (phone, password_hash, user_commitment) VALUES (?, ?, ?)`,
		req.Phone, string(hash), req.UserCommitment,
	)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "手机号已注册"})
		return
	}
	id, _ := res.LastInsertId()
	token, err := a.signToken(req.Phone, uint64(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "签发 token 失败"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{
		"token":          token,
		"phone":          req.Phone,
		"userCommitment": req.UserCommitment,
	})
}

func (a *API) Login(c *gin.Context) {
	var req loginReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求格式无效"})
		return
	}
	var id uint64
	var hash, commitment string
	err := a.DB.QueryRow(
		`SELECT id, password_hash, user_commitment FROM users WHERE phone = ?`,
		req.Phone,
	).Scan(&id, &hash, &commitment)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "手机号或密码错误"})
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "手机号或密码错误"})
		return
	}
	token, err := a.signToken(req.Phone, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "签发 token 失败"})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"token":          token,
		"phone":          req.Phone,
		"userCommitment": commitment,
	})
}

func (a *API) Me(c *gin.Context) {
	phone, _ := c.Get("phone")
	userID, _ := c.Get("userID")
	var commitment string
	_ = a.DB.QueryRow(`SELECT user_commitment FROM users WHERE id = ?`, userID).Scan(&commitment)
	c.JSON(http.StatusOK, gin.H{
		"phone":          phone,
		"userCommitment": commitment,
	})
}

func (a *API) CreateApplication(c *gin.Context) {
	userID, _ := c.Get("userID")
	var req applicationReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求格式无效"})
		return
	}
	if req.CredentialType < 1 || req.CredentialType > 3 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "credentialType 无效"})
		return
	}
	if req.Subject == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "subject 必填"})
		return
	}

	subjectJSON, _ := json.Marshal(req.Subject)
	res, err := a.DB.Exec(`
		INSERT INTO identity_applications (user_id, credential_type, subject_payload, status)
		VALUES (?, ?, ?, 'PENDING')
	`, userID, req.CredentialType, subjectJSON)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建申请失败"})
		return
	}
	appID, _ := res.LastInsertId()
	go a.Review.RunReview(context.Background(), uint64(appID))

	c.JSON(http.StatusCreated, gin.H{
		"applicationId":  appID,
		"status":         "PENDING",
		"credentialType": req.CredentialType,
	})
}

func (a *API) GetApplication(c *gin.Context) {
	userID, _ := c.Get("userID")
	appID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id 无效"})
		return
	}

	var credType int
	var status, rejectReason sql.NullString
	var credPayload []byte
	err = a.DB.QueryRow(`
		SELECT credential_type, status, reject_reason, credential_payload
		FROM identity_applications
		WHERE id = ? AND user_id = ?
	`, appID, userID).Scan(&credType, &status, &rejectReason, &credPayload)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "申请不存在"})
		return
	}

	out := gin.H{
		"applicationId":  appID,
		"credentialType": credType,
		"status":         status.String,
		"verifyPortalUrl": a.Cfg.VerifyPortalURL,
	}
	if rejectReason.Valid {
		out["rejectReason"] = rejectReason.String
	}
	if status.String == "APPROVED" && len(credPayload) > 0 {
		var payload map[string]interface{}
		_ = json.Unmarshal(credPayload, &payload)
		out["credential"] = payload["credential"]
		if v, ok := payload["adultThresholdDate"]; ok {
			out["adultThresholdDate"] = v
		}
		if v, ok := payload["ttlSeconds"]; ok {
			out["ttlSeconds"] = v
		}
	}
	c.JSON(http.StatusOK, out)
}

func (a *API) ListApplications(c *gin.Context) {
	userID, _ := c.Get("userID")
	rows, err := a.DB.Query(`
		SELECT id, credential_type, status, reject_reason, created_at, reviewed_at
		FROM identity_applications WHERE user_id = ? ORDER BY id DESC LIMIT 50
	`, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var id uint64
		var credType int
		var status string
		var reject sql.NullString
		var created, reviewed sql.NullTime
		_ = rows.Scan(&id, &credType, &status, &reject, &created, &reviewed)
		item := gin.H{
			"applicationId":  id,
			"credentialType": credType,
			"status":         status,
			"createdAt":      created.Time,
		}
		if reject.Valid {
			item["rejectReason"] = reject.String
		}
		if reviewed.Valid {
			item["reviewedAt"] = reviewed.Time
		}
		list = append(list, item)
	}
	c.JSON(http.StatusOK, gin.H{"items": list})
}

func (a *API) ListCredentials(c *gin.Context) {
	userID, _ := c.Get("userID")
	rows, err := a.DB.Query(`
		SELECT credential_type, issuer_id, issued_at, expires_at, status
		FROM credentials WHERE user_id = ? ORDER BY id DESC
	`, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var credType int
		var issuer, status string
		var issued, expires int64
		_ = rows.Scan(&credType, &issuer, &issued, &expires, &status)
		list = append(list, gin.H{
			"credentialType": credType,
			"typeLabel":      service.CredentialTypeLabel(credType),
			"issuerId":       issuer,
			"issuedAt":       issued,
			"expiresAt":      expires,
			"status":         status,
		})
	}
	c.JSON(http.StatusOK, gin.H{"items": list})
}

func (a *API) signToken(phone string, userID uint64) (string, error) {
	claims := middleware.Claims{
		Phone: phone,
		UserID: userID,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(a.Cfg.JWTSecret))
}

func formatDateYYYYMMDD(t time.Time) int {
	return t.Year()*10000 + int(t.Month())*100 + t.Day()
}

func (a *API) CreateChallenge(c *gin.Context) {
	var req struct {
		WalletAddress string `json:"walletAddress"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.WalletAddress == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "walletAddress 必填"})
		return
	}
	nonceBytes := make([]byte, 32)
	_, _ = rand.Read(nonceBytes)
	nonce := new(big.Int).SetBytes(nonceBytes).String()
	_, err := a.DB.Exec(
		`INSERT INTO challenges (wallet_address, nonce) VALUES (?, ?)`,
		req.WalletAddress, nonce,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "生成 nonce 失败"})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"nonce":      nonce,
		"serverDate": formatDateYYYYMMDD(time.Now()),
	})
}

func (a *API) Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"ok": true, "service": "auth-api"})
}

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if origin != "" {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Vary", "Origin")
		} else {
			c.Header("Access-Control-Allow-Origin", "*")
		}
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")
		c.Header("Access-Control-Expose-Headers", "Content-Length, Content-Type")
		c.Header("Access-Control-Max-Age", "86400")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func RegisterRoutes(r *gin.Engine, api *API) {
	r.Use(corsMiddleware())

	r.GET("/health", api.Health)

	v1 := r.Group("/api/v1")
	{
		v1.POST("/auth/register", api.Register)
		v1.POST("/auth/login", api.Login)
		v1.POST("/challenge", api.CreateChallenge)
		auth := v1.Group("")
		auth.Use(middleware.AuthRequired(api.Cfg.JWTSecret))
		{
			auth.GET("/auth/me", api.Me)
			auth.POST("/applications", api.CreateApplication)
			auth.GET("/applications/:id", api.GetApplication)
			auth.GET("/applications", api.ListApplications)
			auth.GET("/credentials/me", api.ListCredentials)
		}
	}
}
