import React, { useEffect, useState } from "react";
import { AlertCircle, LoaderCircle, LogOut, Shield, UserRound, X } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

function AdminEmailManager({ onClose }) {
  const { adminRequest } = useAuth();
  const [emails, setEmails] = useState([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadEmails() {
    setLoading(true);
    setError("");
    try {
      const result = await adminRequest("list");
      setEmails(result.emails || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadEmails(); }, []);

  async function addEmail(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminRequest("add", email);
      setEmail("");
      await loadEmails();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeEmail(address) {
    setBusy(true);
    setError("");
    try {
      await adminRequest("remove", address);
      await loadEmails();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-backdrop account-admin-backdrop">
      <section className="ai-dialog account-admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-emails-title">
        <header className="ai-header">
          <div className="ai-heading-icon"><Shield size={22} aria-hidden="true" /></div>
          <div><h2 id="admin-emails-title">Trusted accounts</h2><p>Verified identity is still required at sign-in.</p></div>
          <button className="icon-button" onClick={onClose} aria-label="Close trusted accounts"><X size={20} /></button>
        </header>
        <div className="admin-email-content">
          <form className="admin-email-form" onSubmit={addEmail}>
            <label>
              <span>Email address</span>
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy} placeholder="name@example.com" />
            </label>
            <button className="primary-button" type="submit" disabled={busy || !email.trim()}>
              {busy ? <LoaderCircle className="spinner" size={18} /> : null} Add email
            </button>
          </form>
          {error && <p className="auth-error" role="alert"><AlertCircle size={18} />{error}</p>}
          <h3>Allowed admin sign-ins</h3>
          {loading ? <p className="admin-email-status"><LoaderCircle className="spinner" size={18} /> Loading trusted emails…</p> : (
            <ul className="admin-email-list">
              {emails.map((item) => (
                <li key={item.email}>
                  <span>{item.email}{item.fixed && <small>Primary</small>}</span>
                  {!item.fixed && <button className="outline-button" type="button" disabled={busy} onClick={() => removeEmail(item.email)}>Remove</button>}
                </li>
              ))}
            </ul>
          )}
          <p className="admin-email-note">Adding an address does not grant access by itself. That person must verify their email or authenticate through an enabled OAuth provider.</p>
        </div>
      </section>
    </div>
  );
}

export default function AccountMenu({ email, isAdmin, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setError("");
    try {
      await onSignOut();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="account-menu-wrap">
      <button
        className="topbar-action account-trigger"
        aria-label={`Account: ${email}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        title={email}
      >
        <UserRound size={20} aria-hidden="true" /><span className="account-email">{email.split("@")[0]}</span>
      </button>
      {open && (
        <div className="account-dropdown" role="menu">
          <p className="account-dropdown-email">{email}</p>
          {error && <p className="auth-error" role="alert"><AlertCircle size={17} />{error}</p>}
          {isAdmin && <button role="menuitem" onClick={() => { setOpen(false); setManagerOpen(true); }}><Shield size={18} /> Trusted accounts</button>}
          <button role="menuitem" onClick={signOut}><LogOut size={18} /> Sign out</button>
        </div>
      )}
      {managerOpen && <AdminEmailManager onClose={() => setManagerOpen(false)} />}
    </div>
  );
}
