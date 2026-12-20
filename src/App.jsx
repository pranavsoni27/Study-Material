import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, LoaderCircle, RotateCw } from "lucide-react";
import { getCatalog, getCourse, getSearchIndex } from "./services/courseService.js";
import { useDebouncedValue } from "./hooks/useDebouncedValue.js";
import { StudyProvider, useStudy } from "./context/StudyContext.jsx";
import { countLessons, courseLessonId } from "./utils/storage.js";
import AuthGate from "./components/AuthGate.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";

const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const ClassroomPage = lazy(() => import("./pages/ClassroomPage.jsx"));
const AITutor = lazy(() => import("./components/AITutor.jsx"));

const TRACKS = [
  { key: "all", label: "All courses" },
  { key: "javascript", label: "JavaScript" },
  { key: "cpp", label: "C++" },
  { key: "java", label: "Java" },
  { key: "python", label: "Python" },
  { key: "projects", label: "Projects" },
];

function parseAppRoute(pathname = window.location.pathname) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "course" && parts[1]) {
    let courseId;
    try {
      courseId = decodeURIComponent(parts[1]);
    } catch {
      return { section: "all", track: "all" };
    }
    const parsedIndex = parts[2] === undefined ? null : Number(parts[2]);
    return {
      courseId,
      lessonIndex: Number.isInteger(parsedIndex) && parsedIndex >= 0 ? parsedIndex : null,
      section: "all",
      track: "all",
    };
  }
  if (parts[0] === "favorites") return { section: "favorites", track: "all" };
  if (parts[0] === "saved") return { section: "saved", track: "all" };
  if (parts[0] === "history") return { section: "history", track: "all" };
  if (parts[0] === "track" && TRACKS.some((item) => item.key === parts[1])) {
    return { section: "all", track: parts[1] };
  }
  return { section: "all", track: "all" };
}

function courseRoute(courseId, lessonIndex) {
  const base = `/course/${encodeURIComponent(courseId)}`;
  return Number.isInteger(lessonIndex) ? `${base}/${lessonIndex}` : base;
}

function dashboardRoute(section, track) {
  if (section === "favorites" || section === "saved" || section === "history") return `/${section}`;
  if (track !== "all") return `/track/${encodeURIComponent(track)}`;
  return "/";
}

function PageSkeleton() {
  return (
    <main className="app-skeleton" aria-label="Loading Study Material">
      <aside className="skeleton-sidebar"><span /><span /><span /><span /></aside>
      <section><span className="skeleton-line short" /><span className="skeleton-line" /><div className="skeleton-cards">{Array.from({ length: 6 }, (_, index) => <span key={index} />)}</div></section>
    </main>
  );
}

function StudyApp({ auth }) {
  const { study, setStudy, studyReady, theme, setTheme, autoplay, setAutoplay, storageError, retryStorageSync } = useStudy();
  const initialRoute = useRef(parseAppRoute());
  const [courses, setCourses] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [searchIndex, setSearchIndex] = useState(null);
  const [searchError, setSearchError] = useState("");
  const [section, setSection] = useState(() => initialRoute.current.section);
  const [track, setTrack] = useState(() => initialRoute.current.track);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("sequence");
  const [layout, setLayout] = useState("grid");
  const [pageSize, setPageSize] = useState(18);
  const [activeCourseId, setActiveCourseId] = useState("");
  const [activeCourse, setActiveCourse] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playerSession, setPlayerSession] = useState(0);
  const [autoPlayIntent, setAutoPlayIntent] = useState(false);
  const [courseLoading, setCourseLoading] = useState(false);
  const [courseError, setCourseError] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [toast, setToast] = useState("");
  const searchInputRef = useRef(null);
  const routeActions = useRef({});
  const openRequest = useRef(0);
  const positionSaved = useRef(new Map());
  const debouncedQuery = useDebouncedValue(query, 250);

  useEffect(() => {
    getCatalog()
      .then((catalog) => {
        if (!Array.isArray(catalog)) throw new Error("The course catalog has an unexpected format.");
        setCourses(catalog);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setCatalogError(error.message);
      })
      .finally(() => setCatalogLoading(false));
  }, []);

  useEffect(() => {
    if (activeCourseId) return undefined;
    if (debouncedQuery.trim().length < 2) {
      setSearchError("");
      return undefined;
    }
    if (searchIndex) return undefined;
    getSearchIndex()
      .then(setSearchIndex)
      .catch((error) => {
        if (error.name !== "AbortError") setSearchError(error.message);
      });
  }, [debouncedQuery, searchIndex, activeCourseId]);

  useEffect(() => {
    document.title = "Study Material";
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${accent}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4.4 0 7.5-3.1 7.5-7.5 0-3.5-2-6.1-4.9-9.2.2 2.4-.7 3.9-2 4.8-.2-3.4-2.1-6.2-5.3-8.1.4 3.9-3.3 7.1-3.3 12.1C4 18.6 7.2 22 12 22Z"/></svg>`;
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) favicon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = theme === "light" ? "#FFFFFF" : "#050708";
  }, [theme]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (auth.adminNotice) setToast(auth.adminNotice);
  }, [auth.adminNotice]);

  useEffect(() => {
    function handleShortcut(event) {
      const activeTag = document.activeElement?.tagName;
      if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(activeTag)) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === "Escape" && ["INPUT", "TEXTAREA"].includes(activeTag)) setQuery("");
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const flatLessons = useMemo(() => {
    if (!activeCourse) return [];
    return (activeCourse.sections || []).flatMap((part, sectionIndex) =>
      (part.lessons || []).map((lesson, lessonIndex) => ({ ...lesson, sectionIndex, lessonIndex })),
    );
  }, [activeCourse]);
  const totalLessons = useMemo(() => courses.reduce((sum, course) => sum + countLessons(course), 0), [courses]);
  const totalCompleted = Object.values(study.completed).reduce((sum, values) => sum + values.length, 0);
  const trackCounts = useMemo(() => courses.reduce((counts, course) => {
    counts[course.language_key] = (counts[course.language_key] || 0) + 1;
    return counts;
  }, {}), [courses]);

  const filteredCourses = useMemo(() => {
    const search = debouncedQuery.trim().toLocaleLowerCase();
    const searchCourseIds = search && searchIndex
      ? new Set(searchIndex.filter((entry) => {
        const title = Array.isArray(entry) ? entry[3] : entry?.title;
        return typeof title === "string" && title.toLocaleLowerCase().includes(search);
      }).map((entry) => Array.isArray(entry) ? courses[entry[0]]?.id : entry?.courseId).filter(Boolean))
      : null;
    let result = courses.filter((course) => {
      if (track !== "all" && course.language_key !== track) return false;
      if (section === "history" && !study.history.some((entry) => entry.courseId === course.id)) return false;
      if (section === "saved" && !study.bookmarks.some((entry) => entry.startsWith(`${course.id}:`))) return false;
      if (section === "favorites" && !study.favorites.includes(course.id)) return false;
      if (!search) return true;
      const matchesCatalog = course.title.toLocaleLowerCase().includes(search)
        || course.sections.some((part) => part.title.toLocaleLowerCase().includes(search));
      return matchesCatalog || Boolean(searchCourseIds?.has(course.id));
    });

    if (sort === "lessons") result = [...result].sort((a, b) => countLessons(b) - countLessons(a));
    if (sort === "title") result = [...result].sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "recent") {
      const recency = new Map([...study.history].reverse().map((entry) => [entry.courseId, entry.updatedAt]));
      result = [...result].sort((a, b) => (recency.get(b.id) || 0) - (recency.get(a.id) || 0));
    }
    return result;
  }, [courses, debouncedQuery, searchIndex, track, section, study.history, study.bookmarks, study.favorites, sort]);

  const rememberLesson = useCallback((courseId, flatIndex) => {
    const entry = { courseId, flatIndex, updatedAt: Date.now() };
    setStudy((current) => ({
      ...current,
      history: [entry, ...current.history.filter((item) => item.courseId !== courseId || item.flatIndex !== flatIndex)].slice(0, 100),
    }));
  }, [setStudy]);

  const openCourse = useCallback(async (courseId, requestedIndex = null, { historyMode = "push" } = {}) => {
    const requestId = openRequest.current + 1;
    openRequest.current = requestId;
    setAutoPlayIntent(historyMode !== "none");
    const priorLesson = study.history.find((entry) => entry.courseId === courseId)?.flatIndex ?? 0;
    const routeIndex = requestedIndex ?? priorLesson;
    if (historyMode !== "none") {
      window.history[historyMode === "replace" ? "replaceState" : "pushState"](
        { courseId, lessonIndex: routeIndex },
        "",
        courseRoute(courseId, routeIndex),
      );
    }
    setActiveCourseId(courseId);
    setActiveCourse(null);
    setCourseLoading(true);
    setCourseError("");
    try {
      const course = await getCourse(courseId);
      if (requestId !== openRequest.current) return;
      const previous = study.history.find((entry) => entry.courseId === courseId);
      let index = requestedIndex ?? previous?.flatIndex ?? 0;
      const search = debouncedQuery.trim().toLocaleLowerCase();
      if (requestedIndex == null && search && searchIndex) {
        const courseIndex = courses.findIndex((item) => item.id === courseId);
        const match = searchIndex.find((entry) => entry[0] === courseIndex && entry[2] >= 0 && entry[3].toLocaleLowerCase().includes(search));
        if (match) {
          index = course.sections.slice(0, match[1]).reduce((sum, item) => sum + item.lessons.length, 0) + match[2];
        }
      }
      index = Math.max(0, Math.min(index, countLessons(course) - 1));
      if (historyMode !== "none") {
        window.history.replaceState({ courseId, lessonIndex: index }, "", courseRoute(courseId, index));
      }
      const completed = study.completed[courseId] || [];
      if (completed.includes(index)) {
        setPlayerSession((value) => value + 1);
        setStudy((current) => ({
          ...current,
          completed: {
            ...current.completed,
            [courseId]: (current.completed[courseId] || []).filter((item) => item !== index),
          },
          positions: { ...current.positions, [courseLessonId(courseId, index)]: 0 },
        }));
      }
      setQuery("");
      setActiveCourse(course);
      setActiveIndex(index);
      rememberLesson(courseId, index);
    } catch (error) {
      if (requestId === openRequest.current) setCourseError(error.message);
    } finally {
      if (requestId === openRequest.current) setCourseLoading(false);
    }
  }, [study.history, study.completed, searchIndex, debouncedQuery, courses, rememberLesson, setStudy]);

  const closeCourse = useCallback(({ fromHistory = false } = {}) => {
    openRequest.current += 1;
    if (!fromHistory) {
      const path = dashboardRoute(section, track);
      window.history.replaceState({ section, track }, "", path);
    }
    setActiveCourseId("");
    setActiveCourse(null);
    setCourseError("");
  }, [section, track]);

  const selectLesson = useCallback((index, { updateRoute = true, autoPlay = true } = {}) => {
    if (!activeCourse || !flatLessons[index]) return;
    setAutoPlayIntent(autoPlay);
    if (updateRoute) {
      window.history.replaceState(
        { courseId: activeCourse.id, lessonIndex: index },
        "",
        courseRoute(activeCourse.id, index),
      );
    }
    if ((study.completed[activeCourse.id] || []).includes(index)) {
      setPlayerSession((value) => value + 1);
      setStudy((current) => ({
        ...current,
        completed: {
          ...current.completed,
          [activeCourse.id]: (current.completed[activeCourse.id] || []).filter((item) => item !== index),
        },
        positions: { ...current.positions, [courseLessonId(activeCourse.id, index)]: 0 },
      }));
    }
    setActiveIndex(index);
    rememberLesson(activeCourse.id, index);
  }, [activeCourse, flatLessons, rememberLesson, study.completed, setStudy]);

  const toggleCompleted = useCallback((index) => {
    if (!activeCourse) return;
    const alreadyCompleted = (study.completed[activeCourse.id] || []).includes(index);
    if (alreadyCompleted && index === activeIndex) {
      setPlayerSession((value) => value + 1);
      setStudy((current) => ({
        ...current,
        completed: {
          ...current.completed,
          [activeCourse.id]: (current.completed[activeCourse.id] || []).filter((item) => item !== index),
        },
        positions: { ...current.positions, [courseLessonId(activeCourse.id, index)]: 0 },
      }));
      return;
    }
    setStudy((current) => {
      const next = new Set(current.completed[activeCourse.id] || []);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return { ...current, completed: { ...current.completed, [activeCourse.id]: [...next].sort((a, b) => a - b) } };
    });
  }, [activeCourse, activeIndex, study.completed, setStudy]);

  const toggleBookmark = useCallback((index) => {
    if (!activeCourse) return;
    const id = courseLessonId(activeCourse.id, index);
    const alreadySaved = study.bookmarks.includes(id);
    setStudy((current) => ({
      ...current,
      bookmarks: current.bookmarks.includes(id) ? current.bookmarks.filter((item) => item !== id) : [...current.bookmarks, id],
    }));
    setToast(alreadySaved ? "Removed from saved lessons." : "Lesson saved.");
  }, [activeCourse, study.bookmarks, setStudy]);

  const toggleFavorite = useCallback((courseId) => {
    const alreadyFavorite = study.favorites.includes(courseId);
    setStudy((current) => ({
      ...current,
      favorites: current.favorites.includes(courseId)
        ? current.favorites.filter((id) => id !== courseId)
        : [...current.favorites, courseId],
    }));
    setToast(alreadyFavorite ? "Course removed from favorites." : "Course added to favorites.");
  }, [study.favorites, setStudy]);

  const savePosition = useCallback((index, seconds) => {
    if (!activeCourse || seconds < 1) return;
    const key = courseLessonId(activeCourse.id, index);
    const last = positionSaved.current.get(key) || 0;
    const current = Math.floor(seconds);
    if (current - last < 10) return;
    positionSaved.current.set(key, current);
    setStudy((previous) => ({
      ...previous,
      positions: { ...previous.positions, [key]: current },
    }));
  }, [activeCourse, setStudy]);

  const finishLesson = useCallback(() => {
    if (!activeCourse) return;
    setStudy((current) => {
      const completed = new Set(current.completed[activeCourse.id] || []);
      completed.add(activeIndex);
      return { ...current, completed: { ...current.completed, [activeCourse.id]: [...completed].sort((a, b) => a - b) } };
    });
    if (autoplay && activeIndex < flatLessons.length - 1) selectLesson(activeIndex + 1);
  }, [activeCourse, activeIndex, autoplay, flatLessons.length, selectLesson, setStudy]);

  const completeLesson = useCallback((index) => {
    if (!activeCourse) return;
    setStudy((current) => {
      const completed = new Set(current.completed[activeCourse.id] || []);
      if (completed.has(index)) return current;
      completed.add(index);
      return { ...current, completed: { ...current.completed, [activeCourse.id]: [...completed].sort((a, b) => a - b) } };
    });
  }, [activeCourse, setStudy]);

  const setSpeed = useCallback((speed) => {
    setStudy((current) => ({ ...current, speed }));
  }, [setStudy]);
  const setVolume = useCallback((volume) => {
    setStudy((current) => ({ ...current, volume }));
  }, [setStudy]);

  const downloadFile = useCallback((lesson) => {
    if (!lesson?.url) {
      setToast("This lesson does not have a downloadable source file.");
      return;
    }
    const params = new URLSearchParams({ url: lesson.url, name: lesson.title, type: lesson.type });
    const link = document.createElement("a");
    link.href = `/.netlify/functions/download-file?${params}`;
    link.target = "_blank";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
    setToast("Download started. Check your browser’s downloads for progress or cancellation.");
  }, []);

  const downloadFolder = useCallback((courseId, sectionIndex) => {
    const params = new URLSearchParams({ courseId });
    if (Number.isInteger(sectionIndex)) params.set("sectionIndex", String(sectionIndex));
    const link = document.createElement("a");
    link.href = `/.netlify/functions/download-folder?${params}`;
    link.target = "_blank";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
    setToast("ZIP archive started. Check your browser downloads to monitor or cancel it.");
  }, []);

  const setThemeAndSave = useCallback(() => setTheme((value) => value === "dark" ? "light" : "dark"), [setTheme]);
  const clearFilters = useCallback(() => { setQuery(""); setTrack("all"); setSection("all"); }, []);
  const searchShortcut = useCallback((event) => {
    if (event.key === "Escape") setQuery("");
  }, []);

  routeActions.current = { openCourse, closeCourse, selectLesson, activeCourseId, activeCourse };

  useEffect(() => {
    function handleLocationChange() {
      const route = parseAppRoute();
      const actions = routeActions.current;
      if (route.courseId) {
        if (actions.activeCourseId === route.courseId && actions.activeCourse) {
          actions.selectLesson(route.lessonIndex ?? 0, { updateRoute: false, autoPlay: true });
        } else {
          actions.openCourse(route.courseId, route.lessonIndex, { historyMode: "none" });
        }
        return;
      }
      actions.closeCourse({ fromHistory: true });
      setSection(route.section);
      setTrack(route.track);
    }

    window.addEventListener("popstate", handleLocationChange);
    handleLocationChange();
    return () => window.removeEventListener("popstate", handleLocationChange);
  }, []);

  useEffect(() => {
    if (activeCourseId || parseAppRoute().courseId) return;
    const path = dashboardRoute(section, track);
    if (window.location.pathname !== path || window.location.search) {
      window.history.replaceState({ section, track }, "", path);
    }
  }, [activeCourseId, section, track]);

  if (!studyReady || catalogLoading) return <PageSkeleton />;
  if (catalogError) {
    return <main className="error-screen"><AlertCircle size={42} /><h1>Course catalog unavailable</h1><p>{catalogError}</p><p>Run <code>npm run prebuild</code> to generate the catalog API files.</p><button className="primary-button" onClick={() => window.location.reload()}><RotateCw size={18} /> Reload</button></main>;
  }

  return (
    <>
      {activeCourseId ? (
        courseLoading || courseError || !activeCourse ? (
          <main className="classroom-loading">
            {courseError ? <><AlertCircle size={35} /><h1>Could not open this course</h1><p>{courseError}</p><button className="outline-button" onClick={closeCourse}>Back to courses</button></> : <><LoaderCircle className="spinner" size={34} /><p>Loading course lessons…</p></>}
          </main>
        ) : (
          <Suspense fallback={<PageSkeleton />}>
            <ClassroomPage
              key={activeCourse.id}
              course={activeCourse}
              activeIndex={activeIndex}
              playerSession={playerSession}
              autoPlayIntent={autoPlayIntent}
              flatLessons={flatLessons}
              saved={study}
              speed={study.speed}
              setSpeed={setSpeed}
              volume={study.volume}
              setVolume={setVolume}
              autoplay={autoplay}
              setAutoplay={setAutoplay}
              isFavorite={study.favorites.includes(activeCourse.id)}
              onToggleFavorite={() => toggleFavorite(activeCourse.id)}
              onBack={closeCourse}
              onSelectLesson={selectLesson}
              onComplete={toggleCompleted}
              onAutoComplete={completeLesson}
              onToggleBookmark={toggleBookmark}
              onDownloadFile={downloadFile}
              onDownloadFolder={downloadFolder}
              onPosition={savePosition}
              onEnded={finishLesson}
              onError={(error) => setToast(error.message)}
              query={query}
              onQueryChange={setQuery}
              searchRef={searchInputRef}
              theme={theme}
              onToggleTheme={setThemeAndSave}
              onOpenAI={() => setAiOpen(true)}
              storageError={storageError}
              onRetryStorageSync={retryStorageSync}
              accountEmail={auth.user.email}
              isAdmin={auth.isAdmin}
              onSignOut={auth.signOut}
            />
          </Suspense>
        )
      ) : (
        <Suspense fallback={<PageSkeleton />}>
          <DashboardPage
            courses={courses}
            filteredCourses={filteredCourses}
            saved={study}
            section={section}
            track={track}
            trackCounts={trackCounts}
            query={query}
            sort={sort}
            layout={layout}
            pageSize={pageSize}
            totalLessons={totalLessons}
            totalCompleted={totalCompleted}
            onOpen={openCourse}
            onDownloadFolder={downloadFolder}
            onToggleFavorite={toggleFavorite}
            onSectionChange={setSection}
            onTrackChange={setTrack}
            onQueryChange={(value) => { setQuery(value); setPageSize(18); }}
            onSortChange={setSort}
            onLayoutChange={setLayout}
            onLoadMore={() => setPageSize((size) => size + 18)}
            onClearFilters={clearFilters}
            theme={theme}
            onToggleTheme={setThemeAndSave}
            onOpenAI={() => setAiOpen(true)}
            onSearchShortcut={searchShortcut}
            searchRef={searchInputRef}
            storageError={storageError}
            searchError={searchError}
            onRetryStorageSync={retryStorageSync}
            accountEmail={auth.user.email}
            isAdmin={auth.isAdmin}
            onSignOut={auth.signOut}
          />
        </Suspense>
      )}
      {aiOpen && (
        <Suspense fallback={<div className="toast-message" role="status">Loading AI study assistant…</div>}>
          <AITutor
            context={activeCourse ? {
              courseTitle: activeCourse.title,
              lessonTitle: flatLessons[activeIndex]?.title,
              sectionTitle: activeCourse.sections[flatLessons[activeIndex]?.sectionIndex]?.title,
              lessonType: flatLessons[activeIndex]?.type,
            } : null}
            onClose={() => setAiOpen(false)}
          />
        </Suspense>
      )}
      {toast && <div className="toast-message" role="status">{toast}</div>}
    </>
  );
}

function SignedInApp() {
  const auth = useAuth();
  if (!auth.ready || !auth.user) return <AuthGate />;
  return (
    <StudyProvider key={auth.user.id} userId={auth.user.id} userEmail={auth.user.email}>
      <StudyApp auth={auth} />
    </StudyProvider>
  );
}

export default function App() {
  return <AuthProvider><SignedInApp /></AuthProvider>;
}
