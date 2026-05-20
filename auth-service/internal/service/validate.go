package service

import (
	"fmt"
	"strconv"
	"time"

	zkcrypto "zk-identity/auth-service/internal/crypto"
	"zk-identity/auth-service/internal/issuer"
)

func ValidateSubject(credentialType int, subject map[string]interface{}) error {
	switch credentialType {
	case zkcrypto.CredentialTypeAgeOver18:
		bd, ok := subject["birthDate"]
		if !ok {
			return fmt.Errorf("birthDate 必填")
		}
		var birth int
		switch v := bd.(type) {
		case float64:
			birth = int(v)
		case string:
			n, err := strconv.Atoi(v)
			if err != nil {
				return fmt.Errorf("birthDate 格式无效")
			}
			birth = n
		default:
			return fmt.Errorf("birthDate 格式无效")
		}
		if birth > issuer.AdultThresholdDate(time.Now()) {
			return fmt.Errorf("未满 18 岁，无法签发年龄凭证")
		}
	case 2:
		if sid, _ := subject["studentId"].(string); sid == "" {
			return fmt.Errorf("studentId 必填")
		}
		year := 0
		switch v := subject["enrollmentYear"].(type) {
		case float64:
			year = int(v)
		case string:
			year, _ = strconv.Atoi(v)
		}
		nowY := time.Now().Year()
		if year < 2000 || year > nowY {
			return fmt.Errorf("enrollmentYear 无效")
		}
	case 3:
		status, _ := subject["licenseStatus"].(string)
		if status != "VALID" {
			return fmt.Errorf("licenseStatus 必须为 VALID")
		}
		cls, _ := subject["licenseClass"].(string)
		allowed := map[string]bool{"C1": true, "C2": true, "B1": true, "B2": true}
		if !allowed[cls] {
			return fmt.Errorf("licenseClass 不在允许范围")
		}
	default:
		return fmt.Errorf("未知凭证类型")
	}
	return nil
}
