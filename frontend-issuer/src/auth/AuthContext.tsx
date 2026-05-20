import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { computeUserCommitment } from "@shared/credential-crypto";
import { deriveSecret } from "@shared/secret-kdf";
import { apiFetch } from "../api/client";

const TOKEN_KEY = "issuer-auth-token";
const PHONE_KEY = "issuer-auth-phone";
const COMMITMENT_KEY = "issuer-user-commitment";

interface AuthState {
  token: string | null;
  phone: string | null;
  userCommitment: string | null;
}

interface AuthContextValue extends AuthState {
  login: (phone: string, password: string) => Promise<void>;
  register: (phone: string, password: string) => Promise<void>;
  logout: () => void;
  deriveLocalSecret: (password: string) => Promise<bigint>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => ({
    token: sessionStorage.getItem(TOKEN_KEY),
    phone: sessionStorage.getItem(PHONE_KEY),
    userCommitment: sessionStorage.getItem(COMMITMENT_KEY),
  }));

  const persist = useCallback((token: string, phone: string, userCommitment: string) => {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(PHONE_KEY, phone);
    sessionStorage.setItem(COMMITMENT_KEY, userCommitment);
    setState({ token, phone, userCommitment });
  }, []);

  const register = useCallback(
    async (phone: string, password: string) => {
      const secret = await deriveSecret(phone, password);
      const userCommitment = (await computeUserCommitment(secret)).toString();
      const data = await apiFetch<{
        token: string;
        phone: string;
        userCommitment: string;
      }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ phone, password, userCommitment }),
      });
      persist(data.token, data.phone, data.userCommitment);
    },
    [persist]
  );

  const login = useCallback(
    async (phone: string, password: string) => {
      const data = await apiFetch<{
        token: string;
        phone: string;
        userCommitment: string;
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ phone, password }),
      });
      persist(data.token, data.phone, data.userCommitment);
    },
    [persist]
  );

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(PHONE_KEY);
    sessionStorage.removeItem(COMMITMENT_KEY);
    setState({ token: null, phone: null, userCommitment: null });
  }, []);

  const deriveLocalSecret = useCallback(
    async (password: string) => {
      if (!state.phone) throw new Error("未登录");
      return deriveSecret(state.phone, password);
    },
    [state.phone]
  );

  const value = useMemo(
    () => ({ ...state, login, register, logout, deriveLocalSecret }),
    [state, login, register, logout, deriveLocalSecret]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth 需在 AuthProvider 内使用");
  return ctx;
}
