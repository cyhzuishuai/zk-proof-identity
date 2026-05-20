import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { Layout } from "./components/Layout";
import { PrivateRoute } from "./components/PrivateRoute";
import { ApplicationStatusPage } from "./pages/ApplicationStatusPage";
import { ApplyCredentialPage } from "./pages/ApplyCredentialPage";
import { LoginPage } from "./pages/LoginPage";
import { MyCredentialsPage } from "./pages/MyCredentialsPage";
import { RegisterPage } from "./pages/RegisterPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Navigate to="/apply" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route element={<PrivateRoute />}>
              <Route path="/apply" element={<ApplyCredentialPage />} />
              <Route path="/apply/:id" element={<ApplicationStatusPage />} />
              <Route path="/credentials" element={<MyCredentialsPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
