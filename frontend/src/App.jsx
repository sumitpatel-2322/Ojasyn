import React, { useEffect, useState } from "react";
import { BrowserRouter } from "react-router-dom";
import { useDispatch } from "react-redux";
import { bootstrapAuth } from "./features/auth/authSlice";
import { ToastProvider } from "./components/common/Toast";
import AppRoutes from "./app/routes";
import "./styles/theme.css";
import "./styles/workspace.css";
import "./styles/landing.css";
import "./styles/authModal.css";
import "./styles/app-common.css";

function AppBootstrap() {
  const dispatch = useDispatch();
  const [theme, setTheme] = useState(() => localStorage.getItem("qms-theme") || "dark");

  useEffect(() => {
    localStorage.setItem("qms-theme", theme);
  }, [theme]);

  useEffect(() => {
    dispatch(bootstrapAuth());
  }, [dispatch]);

  return (
    <ToastProvider>
      <BrowserRouter>
        <AppRoutes theme={theme} setTheme={setTheme} />
      </BrowserRouter>
    </ToastProvider>
  );
}

export default AppBootstrap;
