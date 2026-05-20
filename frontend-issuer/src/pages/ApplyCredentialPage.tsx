import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CredentialType } from "@shared/credential-types";
import { apiFetch } from "../api/client";
import { useAuth } from "../auth/AuthContext";

type Tab = CredentialType;

const TABS: { type: Tab; label: string }[] = [
  { type: CredentialType.AGE_OVER_18, label: "年龄凭证" },
  { type: CredentialType.STUDENT_IDENTITY, label: "学生凭证" },
  { type: CredentialType.DRIVING_LICENSE, label: "驾驶凭证" },
];

export function ApplyCredentialPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(CredentialType.AGE_OVER_18);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [ageForm, setAgeForm] = useState({ realName: "", birthDate: "20030812" });
  const [studentForm, setStudentForm] = useState({
    realName: "",
    schoolName: "",
    studentId: "",
    enrollmentYear: "2023",
  });
  const [drivingForm, setDrivingForm] = useState({
    realName: "",
    licenseNumber: "",
    licenseClass: "C1",
    licenseStatus: "VALID",
  });

  async function submit() {
    if (!token) return;
    setError("");
    setLoading(true);
    try {
      let subject: Record<string, string | number> = {};
      if (tab === CredentialType.AGE_OVER_18) {
        subject = {
          realName: ageForm.realName,
          birthDate: Number(ageForm.birthDate),
        };
      } else if (tab === CredentialType.STUDENT_IDENTITY) {
        subject = {
          ...studentForm,
          enrollmentYear: Number(studentForm.enrollmentYear),
        };
      } else {
        subject = { ...drivingForm };
      }

      const data = await apiFetch<{ applicationId: number }>(
        "/api/v1/applications",
        {
          method: "POST",
          token,
          body: JSON.stringify({ credentialType: tab, subject }),
        }
      );
      navigate(`/apply/${data.applicationId}`);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h1>提交身份材料</h1>
      <p className="muted">填写信息后提交，系统将模拟管理员审核。</p>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.type}
            type="button"
            className={tab === t.type ? "tab active" : "tab"}
            onClick={() => setTab(t.type)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="form" style={{ marginTop: "1rem" }}>
        {tab === CredentialType.AGE_OVER_18 && (
          <>
            <label>
              姓名（可选）
              <input
                value={ageForm.realName}
                onChange={(e) => setAgeForm({ ...ageForm, realName: e.target.value })}
              />
            </label>
            <label>
              出生日期 (YYYYMMDD)
              <input
                value={ageForm.birthDate}
                onChange={(e) => setAgeForm({ ...ageForm, birthDate: e.target.value })}
              />
            </label>
          </>
        )}
        {tab === CredentialType.STUDENT_IDENTITY && (
          <>
            <label>
              姓名
              <input
                value={studentForm.realName}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, realName: e.target.value })
                }
              />
            </label>
            <label>
              学校
              <input
                value={studentForm.schoolName}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, schoolName: e.target.value })
                }
              />
            </label>
            <label>
              学号
              <input
                value={studentForm.studentId}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, studentId: e.target.value })
                }
              />
            </label>
            <label>
              入学年份
              <input
                value={studentForm.enrollmentYear}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, enrollmentYear: e.target.value })
                }
              />
            </label>
            <p className="warn">学生凭证链上验证尚未接入，可先体验审核流程。</p>
          </>
        )}
        {tab === CredentialType.DRIVING_LICENSE && (
          <>
            <label>
              姓名
              <input
                value={drivingForm.realName}
                onChange={(e) =>
                  setDrivingForm({ ...drivingForm, realName: e.target.value })
                }
              />
            </label>
            <label>
              驾驶证号
              <input
                value={drivingForm.licenseNumber}
                onChange={(e) =>
                  setDrivingForm({ ...drivingForm, licenseNumber: e.target.value })
                }
              />
            </label>
            <label>
              准驾车型
              <select
                value={drivingForm.licenseClass}
                onChange={(e) =>
                  setDrivingForm({ ...drivingForm, licenseClass: e.target.value })
                }
              >
                <option value="C1">C1</option>
                <option value="C2">C2</option>
                <option value="B1">B1</option>
                <option value="B2">B2</option>
              </select>
            </label>
            <p className="warn">驾驶凭证链上验证尚未接入，可先体验审核流程。</p>
          </>
        )}
        {error && <p className="error-text">{error}</p>}
        <button type="button" disabled={loading} onClick={submit}>
          {loading ? "提交中…" : "提交审核"}
        </button>
      </div>
    </section>
  );
}
