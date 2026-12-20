import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { callAccountFunction, getDeviceId, supabase, supabaseConfigured } from "../services/supabase.js";

const AuthContext = createContext(null);
const REMEMBERED_ACCOUNTS_KEY = "study-material-remembered-accounts";
const ADMIN_MODE_KEY = "study-material-admin-requested";
const ADMIN_SIGNIN_ONLY_EMAILS = new Set([
  "pranavsoni2702@gmail.com",
  "parassoni2429y@gmail.com",
]);

function readRememberedAccounts() {
  try {
    const stored = JSON.parse(localStorage.getItem(REMEMBERED_ACCOUNTS_KEY) || "[]");
    return Array.isArray(stored)
      ? [...new Set(stored.filter((email) => typeof email === "string" && email.includes("@")))].slice(0, 5)
      : [];
  } catch (error) {
    console.error("Could not read remembered account emails.", error);
    return [];
  }
}

function saveRememberedAccount(email) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  const accounts = [normalized, ...readRememberedAccounts().filter((saved) => saved !== normalized)].slice(0, 5);
  try {
    localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (error) {
    console.error("Could not save the remembered account email.", error);
  }
}

function saveAdminIntent(value) {
  try {
    if (value) sessionStorage.setItem(ADMIN_MODE_KEY, "true");
    else sessionStorage.removeItem(ADMIN_MODE_KEY);
  } catch (error) {
    console.error("Could not save the requested sign-in mode.", error);
  }
}

function readAdminIntent() {
  try {
    return sessionStorage.getItem(ADMIN_MODE_KEY) === "true";
  } catch (error) {
    console.error("Could not read the requested sign-in mode.", error);
    return false;
  }
}

export function AuthProvider({ children }) {
  const [state, setState] = useState({
    configured: supabaseConfigured,
    ready: false,
    checking: false,
    session: null,
    user: null,
    isAdmin: false,
    adminNotice: "",
    error: "",
  });
  const [rememberedAccounts, setRememberedAccounts] = useState(readRememberedAccounts);
  const stateRef = useRef(state);
  const activationSequence = useRef(0);
  const activations = useRef(new Map());
  const pendingAuthError = useRef("");
  stateRef.current = state;

  const clearError = useCallback(() => {
    setState((current) => ({ ...current, error: "" }));
  }, []);

  const activateSession = useCallback((session, action) => {
    if (!session?.access_token || !supabase) return Promise.resolve();
    const key = `${session.access_token}:${action}`;
    if (activations.current.has(key)) return activations.current.get(key);
    const attempt = ++activationSequence.current;
    const sameUser = stateRef.current.user?.id === session.user?.id;
    setState((current) => ({
      ...current,
      ready: sameUser,
      checking: !sameUser,
      session: sameUser ? session : null,
      user: sameUser ? current.user : null,
      isAdmin: sameUser ? current.isAdmin : false,
      error: "",
    }));

    const activation = Promise.resolve().then(() => callAccountFunction("device-session", session, {
      action,
      deviceId: getDeviceId(),
    })).then((result) => {
      if (attempt !== activationSequence.current) return;
      const requestedAdmin = action === "register" && readAdminIntent();
      const adminNotice = requestedAdmin && !result.isAdmin
        ? "This account is signed in as a learner; it is not authorized for admin access."
        : "";
      if (action === "register") saveAdminIntent(false);
      setState({
        configured: true,
        ready: true,
        checking: false,
        session,
        user: session.user,
        isAdmin: Boolean(result.isAdmin),
        adminNotice,
        error: "",
      });
      if (session.user?.email) {
        saveRememberedAccount(session.user.email);
        setRememberedAccounts(readRememberedAccounts());
      }
    }).catch((error) => {
      if (attempt !== activationSequence.current) return;
      pendingAuthError.current = error.message;
      setState({
        configured: true,
        ready: true,
        checking: false,
        session: null,
        user: null,
        isAdmin: false,
        adminNotice: "",
        error: error.message,
      });
      void Promise.resolve().then(() => callAccountFunction("device-session", session, {
        action: "logout",
        deviceId: getDeviceId(),
      })).catch((releaseError) => {
        console.error("Could not release a rejected account device.", releaseError);
      });
      void supabase.auth.signOut({ scope: "local" }).catch((signOutError) => {
        console.error("Could not clear a rejected browser session.", signOutError);
      });
    }).finally(() => {
      activations.current.delete(key);
    });
    activations.current.set(key, activation);
    return activation;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setState((current) => ({ ...current, configured: false, ready: true }));
      return undefined;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        activationSequence.current += 1;
        activations.current.clear();
        setState((current) => ({
          configured: true,
          ready: true,
          checking: false,
          session: null,
          user: null,
          isAdmin: false,
          adminNotice: "",
          error: pendingAuthError.current || current.error,
        }));
        pendingAuthError.current = "";
        return;
      }
      if (!session) {
        if (event === "INITIAL_SESSION") {
          setState((current) => ({ ...current, ready: true, checking: false }));
        }
        return;
      }
      if (event === "TOKEN_REFRESHED" && stateRef.current.user?.id === session.user?.id) {
        setState((current) => ({ ...current, session }));
        return;
      }
      void activateSession(session, "register");
    });

    return () => subscription.unsubscribe();
  }, [activateSession]);

  useEffect(() => {
    if (!state.user || !state.session) return undefined;
    let lastTouch = 0;
    const touchOnActivity = () => {
      const now = Date.now();
      if (now - lastTouch < 5 * 60 * 1000) return;
      lastTouch = now;
      const session = stateRef.current.session;
      if (session) void activateSession(session, "touch");
    };
    const touchWhenVisible = () => {
      if (document.visibilityState === "visible") touchOnActivity();
    };
    document.addEventListener("pointerdown", touchOnActivity, { passive: true });
    document.addEventListener("keydown", touchOnActivity);
    document.addEventListener("touchstart", touchOnActivity, { passive: true });
    document.addEventListener("visibilitychange", touchWhenVisible);
    return () => {
      document.removeEventListener("pointerdown", touchOnActivity);
      document.removeEventListener("keydown", touchOnActivity);
      document.removeEventListener("touchstart", touchOnActivity);
      document.removeEventListener("visibilitychange", touchWhenVisible);
    };
  }, [activateSession, state.session?.access_token, state.user?.id]);

  const signUp = useCallback(async (email, password, requestAdmin = false) => {
    if (!supabase) throw new Error("Authentication is not configured. See the Supabase setup instructions.");
    const normalizedEmail = email.trim().toLowerCase();
    if (ADMIN_SIGNIN_ONLY_EMAILS.has(normalizedEmail)) {
      const error = new Error("The admin account uses sign-in only. Enter its existing password.");
      error.code = "ADMIN_SIGNUP_DISABLED";
      throw error;
    }
    clearError();
    saveAdminIntent(requestAdmin);
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
    saveRememberedAccount(normalizedEmail);
    setRememberedAccounts(readRememberedAccounts());
    return data;
  }, [clearError]);

  const verifySignupOtp = useCallback(async (email, token) => {
    if (!supabase) throw new Error("Authentication is not configured. See the Supabase setup instructions.");
    clearError();
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: "email",
    });
    if (error) throw error;
    return data;
  }, [clearError]);

  const resendSignupOtp = useCallback(async (email) => {
    if (!supabase) throw new Error("Authentication is not configured. See the Supabase setup instructions.");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
  }, []);

  const signInWithPassword = useCallback(async (email, password, requestAdmin = false) => {
    if (!supabase) throw new Error("Authentication is not configured. See the Supabase setup instructions.");
    clearError();
    saveAdminIntent(requestAdmin);
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error) throw error;
    saveRememberedAccount(normalizedEmail);
    setRememberedAccounts(readRememberedAccounts());
    return data;
  }, [clearError]);

  const signInWithProvider = useCallback(async (provider, requestAdmin = false) => {
    if (!supabase) throw new Error("Authentication is not configured. See the Supabase setup instructions.");
    clearError();
    saveAdminIntent(requestAdmin);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.href.split("#")[0],
        ...(provider === "github" ? { scopes: "read:user user:email" } : {}),
      },
    });
    if (error) throw error;
  }, [clearError]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    clearError();
    saveAdminIntent(false);
    const session = stateRef.current.session;
    let releaseError = null;
    if (session) {
      try {
        await callAccountFunction("device-session", session, {
          action: "logout",
          deviceId: getDeviceId(),
        });
      } catch (error) {
        releaseError = error;
      }
    }
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
    if (releaseError) {
      setState((current) => ({
        ...current,
        error: `Signed out, but this device could not be released from the account: ${releaseError.message}`,
      }));
    }
  }, [clearError]);

  const adminRequest = useCallback(async (action, email) => {
    const session = stateRef.current.session;
    if (!session) throw new Error("Sign in again to manage trusted emails.");
    return callAccountFunction("admin-emails", session, { action, email });
  }, []);

  const value = useMemo(() => ({
    ...state,
    rememberedAccounts,
    clearError,
    signUp,
    verifySignupOtp,
    resendSignupOtp,
    signInWithPassword,
    signInWithProvider,
    signOut,
    adminRequest,
  }), [
    state,
    rememberedAccounts,
    clearError,
    signUp,
    verifySignupOtp,
    resendSignupOtp,
    signInWithPassword,
    signInWithProvider,
    signOut,
    adminRequest,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
