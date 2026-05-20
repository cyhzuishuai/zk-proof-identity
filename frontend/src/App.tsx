import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AgeVerifyPage } from "./pages/AgeVerifyPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/age" replace />} />
          <Route path="/age" element={<AgeVerifyPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
