import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_STUDY_STATE, normalizeStudyState, readStorage, STORAGE_KEY, writeStorage } from "../utils/storage.js";
import { supabase } from "../services/supabase.js";

const StudyContext = createContext(null);
const PRIMARY_ADMIN_EMAIL = "pranavsoni2702@gmail.com";
const LEGACY_IMPORT_KEY = "study-material-legacy-state-imported";

function accountStorageKey(userId) {
  return `${STORAGE_KEY}:account:${userId}`;
}

function readAccountRecord(userId, email) {
  const record = readStorage(accountStorageKey(userId), null);
  if (record && typeof record === "object" && record.state && typeof record.state === "object") {
    return { state: normalizeStudyState(record.state), savedAt: Number(record.savedAt) || 0 };
  }
  if (email?.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
    try {
      if (localStorage.getItem(LEGACY_IMPORT_KEY) === userId) {
        return { state: { ...DEFAULT_STUDY_STATE }, savedAt: 0 };
      }
    } catch (error) {
      console.error("Could not check the local study-data import status.", error);
    }
    const legacy = readStorage(STORAGE_KEY, readStorage("study-studio-state-v1", null));
    if (legacy && typeof legacy === "object") return { state: normalizeStudyState(legacy), savedAt: 0, legacy: true };
  }
  return { state: { ...DEFAULT_STUDY_STATE }, savedAt: 0 };
}

export function StudyProvider({ children, userId, userEmail }) {
  const [study, setStudy] = useState(() => readAccountRecord(userId, userEmail).state);
  const [studyReady, setStudyReady] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("study-material-theme")
        || localStorage.getItem("study-studio-theme")
        || "dark";
    } catch (error) {
      console.error("Could not read the theme preference.", error);
      return "dark";
    }
  });
  const [autoplay, setAutoplay] = useState(() => readStorage(`study-material-autoplay:${userId}`, true));
  const [storageError, setStorageError] = useState("");
  const [syncAttempt, setSyncAttempt] = useState(0);
  const cloudReady = useRef(false);
  const storageKey = accountStorageKey(userId);

  useEffect(() => {
    let active = true;
    cloudReady.current = false;

    async function loadAccountState() {
      const localRecord = readAccountRecord(userId, userEmail);
      try {
        const { data, error } = await supabase
          .from("study_state")
          .select("state, updated_at")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) throw error;
        if (!active) return;

        const remoteTime = data?.updated_at ? Date.parse(data.updated_at) : 0;
        const nextState = data && remoteTime >= localRecord.savedAt
          ? normalizeStudyState(data.state)
          : localRecord.state;
        setStudy(nextState);
        cloudReady.current = true;

        if (localRecord.legacy) {
          try {
            localStorage.setItem(LEGACY_IMPORT_KEY, userId);
          } catch (error) {
            console.error("Could not record the local study-data import.", error);
          }
        }
        setStorageError("");
      } catch (error) {
        if (!active) return;
        setStorageError(`Cloud study data could not be loaded: ${error.message}. Changes are saved only in this browser until sync is restored.`);
      } finally {
        if (active) setStudyReady(true);
      }
    }

    function retryWhenOnline() {
      setSyncAttempt((attempt) => attempt + 1);
    }

    window.addEventListener("online", retryWhenOnline);
    loadAccountState();
    return () => {
      active = false;
      window.removeEventListener("online", retryWhenOnline);
    };
  }, [userId, userEmail, syncAttempt]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
    try {
      localStorage.setItem("study-material-theme", theme);
    } catch (error) {
      console.error("Could not save the theme preference.", error);
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(`study-material-autoplay:${userId}`, String(autoplay));
    } catch (error) {
      console.error("Could not save the autoplay preference.", error);
    }
  }, [autoplay, userId]);

  useEffect(() => {
    if (!studyReady) return undefined;
    const savedAt = Date.now();
    const localSaved = writeStorage(storageKey, { state: study, savedAt });
    if (!localSaved) setStorageError("Progress could not be saved in this browser.");
    if (!cloudReady.current) return undefined;

    const timer = window.setTimeout(async () => {
      const { error } = await supabase
        .from("study_state")
        .upsert({
          user_id: userId,
          state: study,
          updated_at: new Date(savedAt).toISOString(),
        }, { onConflict: "user_id" });
      if (error) setStorageError(`Cloud study data could not be saved: ${error.message}.`);
      else if (localSaved) setStorageError("");
    }, 700);
    return () => window.clearTimeout(timer);
  }, [study, studyReady, storageKey, userId]);

  const retryStorageSync = useCallback(() => {
    setSyncAttempt((attempt) => attempt + 1);
  }, []);

  const value = useMemo(() => ({
    study,
    setStudy,
    studyReady,
    theme,
    setTheme,
    autoplay,
    setAutoplay,
    storageError,
    retryStorageSync,
  }), [study, studyReady, theme, autoplay, storageError, retryStorageSync]);

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const context = useContext(StudyContext);
  if (!context) throw new Error("useStudy must be used inside StudyProvider.");
  return context;
}
