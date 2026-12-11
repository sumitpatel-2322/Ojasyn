import React from "react";
import { useNavigate } from "react-router-dom";

const AuthModal = ({ authModal, setAuthModal }) => {
  const navigate = useNavigate();

  if (!authModal) return null;

  const closeModal = () => setAuthModal?.(null);

  const go = (path) => {
    closeModal();
    navigate(path);
  };

  return (
    <div
      className="auth-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" type="button" aria-label="Close" onClick={closeModal}>
          ×
        </button>
        <div className="auth-mark">▣</div>
        <h2 id="auth-title">Welcome to OJASYN</h2>
        <p className="auth-subtitle">Choose how you want to continue.</p>

        <div className="portal-choice-list">
          <button className="portal-choice customer-choice" type="button" onClick={() => go("/login")}>
            <span className="portal-choice-icon">♙</span>
            <span className="portal-choice-copy">
              <strong>Sign In (Customer, Chemist &amp; Staff)</strong>
              <small>Access your QMS workspace, complaint tracker, or organization portal.</small>
            </span>
            <span className="portal-choice-arrow">→</span>
          </button>

          <button className="portal-choice employee-choice" type="button" onClick={() => go("/register")}>
            <span className="portal-choice-icon">▥</span>
            <span className="portal-choice-copy">
              <strong>Create Account</strong>
              <small>Register as a Customer, Chemist/Pharmacy, or Organization Owner.</small>
            </span>
            <span className="portal-choice-arrow">→</span>
          </button>
        </div>

        <p className="auth-switch">
          Have an employee invitation? Open your invitation link directly or sign in first.
        </p>
      </section>
    </div>
  );
};

export default AuthModal;
