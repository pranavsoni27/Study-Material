import React, { useState } from "react";
import { AlertCircle, Check, GitBranch, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import FlameLogo from "./FlameLogo.jsx";

export default function AuthGate() {
  const auth = useAuth();
  const [mode, setMode] = useState("login");
  const [step, setStep] = useState("form");
  const [email, setEmail] = useState(auth.rememberedAccounts[0] || "");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [adminMode, setAdminMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (step === "verify") {
        await auth.verifySignupOtp(email, otp);
      } else if (mode === "signup") {
        const result = await auth.signUp(email, password, adminMode);
        if (!result.session) {
          setStep("verify");
          setMessage(`Enter the verification code sent to ${email.trim()}.`);
        }
      } else {
        await auth.signInWithPassword(email, password, adminMode);
      }
      setPassword("");
    } catch (requestError) {
      if (requestError.code === "ADMIN_SIGNUP_DISABLED") {
        setMode("login");
        setStep("form");
        setOtp("");
        setPassword("");
      }
      setError(requestError.message || "Authentication could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function startProvider(provider) {
    setError("");
    setBusy(true);
    try {
      await auth.signInWithProvider(provider, adminMode);
    } catch (requestError) {
      const providerLabel = provider === "google" ? "Google" : "GitHub";
      const message = requestError.message || `${providerLabel} sign-in could not be started.`;
      setError(/unsupported provider|provider is not enabled/i.test(message)
        ? `${providerLabel} sign-in isn't enabled for this site yet. Use email and password for now.`
        : message);
      setBusy(false);
    }
  }

  async function resendCode() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await auth.resendSignupOtp(email);
      setMessage(`A new verification code was sent to ${email.trim()}.`);
    } catch (requestError) {
      setError(requestError.message || "A new code could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setStep("form");
    setOtp("");
    setPassword("");
    setError("");
    setMessage("");
    auth.clearError();
  }

  const displayError = error || auth.error;
  const backendSetupError = Boolean(displayError && /not configured|schema setup|supabase\/schema\.sql|device registry/i.test(displayError));

  if (!auth.ready && auth.configured) {
    return (
      <main className="auth-gate">
        <section className="auth-card auth-loading" role="status">
          <LoaderCircle className="spinner" size={32} />
          <p>Restoring your secure sign-in…</p>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-gate">
      <section className="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="auth-brand"><FlameLogo size={32} /><span>Study Material</span></div>
        <div className="auth-main-grid">
          <aside className="auth-aside">
            <div>
              <span className="auth-eyebrow">YOUR PERSONAL STUDY SPACE</span>
              <h2>Make progress, one lesson at a time.</h2>
              <p>Keep courses, saved lessons, and learning progress together in one place.</p>
              <ul className="auth-benefits">
                <li><Check size={18} aria-hidden="true" /> Pick up where you left off</li>
                <li><Check size={18} aria-hidden="true" /> Save courses and lessons</li>
                <li><Check size={18} aria-hidden="true" /> Get help from the AI study assistant</li>
              </ul>
            </div>
            <p className="auth-device-note"><ShieldCheck size={18} aria-hidden="true" /> Secure account access on up to two devices. Sign-ins expire after 30 days of inactivity.</p>
          </aside>

          <div className="auth-panel">
            <div className="auth-panel-heading">
              <span className="auth-eyebrow">{step === "verify" ? "SECURE YOUR ACCOUNT" : "ACCOUNT ACCESS"}</span>
              <h1 id="auth-title">{!auth.configured ? "Sign-in unavailable" : step === "verify" ? "Verify your email" : mode === "signup" ? "Create your account" : "Welcome back"}</h1>
              <p className="auth-subtitle">
                {!auth.configured
                  ? "Account access is temporarily unavailable. Please try again later."
                  : step === "verify"
                    ? "Enter the one-time code from your email to activate your account."
                    : mode === "signup"
                      ? "Create an account to keep your study progress synced."
                      : "Sign in to continue learning with your saved progress."}
              </p>
            </div>

            {!auth.configured ? (
              <div className="auth-unavailable-note" role="status">
                  <AlertCircle size={19} aria-hidden="true" />
                <span>Your account details have not been checked.</span>
              </div>
            ) : (
              <>
                {auth.rememberedAccounts.length > 0 && step === "form" && mode === "login" && (
                  <div className="remembered-accounts">
                    <span className="auth-field-label">Remembered emails</span>
                    <div className="remembered-account-list">
                      {auth.rememberedAccounts.map((savedEmail) => (
                        <button key={savedEmail} type="button" className={`remembered-account ${email === savedEmail ? "selected" : ""}`} onClick={() => setEmail(savedEmail)}>
                          <Mail size={17} aria-hidden="true" /><span>{savedEmail}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {step === "form" && (
                  <div className="auth-provider-buttons">
                    <button type="button" className="outline-button" disabled={busy} onClick={() => startProvider("google")}>
                      <span className="oauth-provider-mark" aria-hidden="true">G</span> Continue with Google
                    </button>
                    <button type="button" className="outline-button" disabled={busy} onClick={() => startProvider("github")}>
                      <GitBranch size={19} aria-hidden="true" /> Continue with GitHub
                    </button>
                  </div>
                )}

                {step === "form" && <div className="auth-divider"><span>or continue with email</span></div>}

                <form className="auth-form" onSubmit={submit}>
                  <label>
                    <span>Email address</span>
                    <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required disabled={busy || step === "verify"} />
                  </label>
                  {step === "verify" ? (
                    <label>
                      <span>Verification code</span>
                      <input type="text" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\s/g, ""))} inputMode="numeric" autoComplete="one-time-code" maxLength={8} required disabled={busy} />
                    </label>
                  ) : (
                    <label>
                      <span>Password</span>
                      <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required disabled={busy} />
                    </label>
                  )}
                  {step === "form" && (
                    <label className="auth-admin-toggle">
                      <input type="checkbox" checked={adminMode} onChange={(event) => setAdminMode(event.target.checked)} />
                      <span>Request admin access</span>
                    </label>
                  )}
                  {displayError && (
                    <div className="auth-error" role="alert">
                      <AlertCircle size={18} aria-hidden="true" />
                      <div><strong>{backendSetupError ? "Sign-in is temporarily unavailable" : "Sign-in could not be completed"}</strong><span>{backendSetupError ? "Please try again later." : displayError}</span>
                      </div>
                    </div>
                  )}
                  {message && <p className="auth-message" role="status">{message}</p>}
                  <button className="primary-button auth-submit" type="submit" disabled={busy || !email.trim() || (step === "verify" ? !otp.trim() : !password)}>
                    {busy ? <LoaderCircle className="spinner" size={19} /> : null}
                    {step === "verify" ? "Verify code" : mode === "signup" ? "Create account" : "Sign in"}
                  </button>
                  {step === "verify" && (
                    <div className="auth-inline-actions">
                      <button type="button" onClick={resendCode} disabled={busy}>Resend code</button>
                      <button type="button" onClick={() => { setStep("form"); setOtp(""); setError(""); setMessage(""); }}>Change email</button>
                    </div>
                  )}
                  {step === "form" && (
                    <p className="auth-mode-switch">
                      {mode === "signup" ? "Already have an account?" : "New to Study Material?"}{" "}
                      <button type="button" onClick={() => changeMode(mode === "signup" ? "login" : "signup")} disabled={busy}>
                        {mode === "signup" ? "Sign in" : "Create account"}
                      </button>
                    </p>
                  )}
                </form>
                <p className="auth-security-note">Passwords are sent only to Supabase over HTTPS. This browser remembers emails, never passwords.</p>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
