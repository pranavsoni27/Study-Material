import React, { lazy, memo, Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Play,
  Search,
  Sun,
  Video,
  Moon,
  Heart,
  Sparkles,
} from "lucide-react";
import VirtualizedList from "../components/VirtualizedList.jsx";
import FlameLogo from "../components/FlameLogo.jsx";
import AccountMenu from "../components/AccountMenu.jsx";
import { courseLessonId } from "../utils/storage.js";
import { formatDuration } from "../utils/media.js";

const VideoPlayer = lazy(() => import("../components/VideoPlayer.jsx"));

const LessonRow = memo(function LessonRow({ item, index, active, completed, bookmarked, onSelect, onToggleBookmark, onDownload }) {
  const Icon = item.type === "pdf" ? FileText : Video;
  return (
    <div className={`lesson-row ${active ? "current" : ""}`}>
      <button className="lesson-select" onClick={() => onSelect(index)} aria-current={active ? "true" : undefined}>
        <Icon size={18} className="lesson-type" aria-hidden="true" />
        <span className="lesson-name">{item.title}</span>
        {completed && <Check size={17} className="lesson-done" aria-label="Completed" />}
      </button>
      <button className={`bookmark-mini icon-button ${bookmarked ? "bookmarked" : ""}`} onClick={() => onToggleBookmark(index)} aria-label={`${bookmarked ? "Remove saved" : "Save"} ${item.title}`}>
        <Bookmark size={18} fill={bookmarked ? "currentColor" : "none"} />
      </button>
      <button className="lesson-download icon-button" onClick={() => onDownload(item)} aria-label={`Download ${item.title}`} title="Download file">
        <ArrowDownToLine size={19} />
      </button>
    </div>
  );
});

function MediaSkeleton() {
  return <div className="media-skeleton" aria-label="Loading video player"><span /></div>;
}

export default function ClassroomPage({
  course,
  activeIndex,
  playerSession,
  autoPlayIntent,
  flatLessons,
  saved,
  speed,
  setSpeed,
  volume,
  setVolume,
  autoplay,
  setAutoplay,
  onBack,
  onSelectLesson,
  onComplete,
  onToggleBookmark,
  onDownloadFile,
  onDownloadFolder,
  isFavorite,
  onToggleFavorite,
  onPosition,
  onEnded,
  onAutoComplete,
  onError,
  query,
  onQueryChange,
  searchRef,
  theme,
  onToggleTheme,
  onOpenAI,
  storageError,
  onRetryStorageSync,
  accountEmail,
  isAdmin,
  onSignOut,
}) {
  const [expanded, setExpanded] = useState(() => {
    let remaining = activeIndex;
    const sectionIndex = (course.sections || []).findIndex((section) => {
      if (remaining < section.lessons.length) return true;
      remaining -= section.lessons.length;
      return false;
    });
    return { [Math.max(0, sectionIndex)]: true };
  });
  const [lessonFilter, setLessonFilter] = useState("all");
  const [duration, setDuration] = useState(0);
  const active = flatLessons[activeIndex];
  const completed = useMemo(() => new Set(saved.completed[course.id] || []), [saved.completed, course.id]);
  const bookmarks = useMemo(() => new Set(saved.bookmarks), [saved.bookmarks]);
  const activePosition = saved.positions[courseLessonId(course.id, activeIndex)] || 0;

  useEffect(() => {
    setDuration(0);
  }, [active?.url]);

  function sectionRows(sectionIndex, lessons) {
    let offset = 0;
    for (let index = 0; index < sectionIndex; index += 1) offset += course.sections[index].lessons.length;
    const lowerQuery = query.trim().toLowerCase();
    return lessons.map((lesson, lessonIndex) => ({ item: lesson, index: offset + lessonIndex }))
      .filter(({ item, index }) => {
        if (lowerQuery && !item.title.toLowerCase().includes(lowerQuery)) return false;
        if (lessonFilter === "video" && item.type !== "video") return false;
        if (lessonFilter === "pdf" && item.type !== "pdf") return false;
        if (lessonFilter === "saved" && !bookmarks.has(courseLessonId(course.id, index))) return false;
        if (lessonFilter === "remaining" && completed.has(index)) return false;
        return true;
      });
  }

  return (
    <div className="app-shell in-classroom">
      <aside className="sidebar classroom-sidebar">
        <button className="brand" onClick={onBack} aria-label="Study Material home"><FlameLogo size={30} /><span>Study Material</span></button>
        <div className="sidebar-course">
          <img src={course.poster} alt="" width="56" height="56" loading="lazy" />
          <div><span className="side-label">NOW STUDYING</span><strong>{course.title}</strong></div>
        </div>
        <button className="download-folder-button" onClick={() => onDownloadFolder(course.id)}><ArrowDownToLine size={20} /> Download course ZIP</button>
        <div className="sidebar-bottom">
          <div className="progress-card"><div className="progress-card-heading"><span>COURSE PROGRESS</span><strong>{completed.size}/{flatLessons.length}</strong></div><div className="progress-track"><span style={{ width: `${flatLessons.length ? completed.size / flatLessons.length * 100 : 0}%` }} /></div><p>{flatLessons.length ? Math.round(completed.size / flatLessons.length * 100) : 0}% complete</p></div>
          <button className="theme-control" onClick={onToggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
            {theme === "dark" ? <Sun size={21} /> : <Moon size={21} />}<span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
          </button>
        </div>
      </aside>
      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><button onClick={onBack}>Home</button><ChevronRight size={17} /><strong>{course.title}</strong></div>
          <div className="topbar-actions">
            <label className="search-box classroom-search"><Search size={20} /><input ref={searchRef} value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Search in this course" aria-label="Search course lessons" /><kbd>/</kbd></label>
            <button className={`topbar-action ${isFavorite ? "selected" : ""}`} onClick={() => onToggleFavorite(course.id)} aria-label={`${isFavorite ? "Remove" : "Add"} ${course.title} ${isFavorite ? "from" : "to"} favorites`} aria-pressed={isFavorite} title={isFavorite ? "Remove from favorites" : "Add to favorites"}><Heart size={21} fill={isFavorite ? "currentColor" : "none"} /></button>
            <button className="topbar-action ai-action" onClick={onOpenAI} aria-label="Open AI study assistant" title="AI study assistant"><Sparkles size={21} /><span>AI</span></button>
            <AccountMenu email={accountEmail} isAdmin={isAdmin} onSignOut={onSignOut} />
          </div>
        </header>
        <section className="classroom">
          <div className="classroom-top">
            <div className="classroom-course-heading"><img src={course.poster} alt="" width="48" height="48" /><div><h1>{course.title}</h1><p>{course.total_sections} sections <span>·</span> {flatLessons.length.toLocaleString()} lessons</p></div></div>
          </div>
          {storageError && <p className="storage-warning" role="status">{storageError}<button className="outline-button" type="button" onClick={onRetryStorageSync}>Retry sync</button></p>}
          <div className="classroom-grid">
            <section className="lesson-column">
              <div className="media-frame">
                {active?.type === "pdf" ? (
                  <div className="pdf-frame">
                    <div className="pdf-toolbar"><span><FileText size={19} />{active.title}</span><button type="button" onClick={() => onDownloadFile(active)}>Download PDF <ArrowDownToLine size={17} /></button></div>
                    <iframe title={active.title} src={active.url} loading="lazy" />
                  </div>
                ) : active?.url ? (
                  <Suspense fallback={<MediaSkeleton />}>
                    <VideoPlayer
                      key={`${active.url}-${activeIndex}-${playerSession}`}
                      lesson={active}
                      startAt={activePosition}
                      autoPlayOnLoad={autoPlayIntent}
                      speed={speed}
                      setSpeed={setSpeed}
                      volume={volume}
                      setVolume={setVolume}
                      onEnded={onEnded}
                      onComplete={() => onAutoComplete(activeIndex)}
                      onPosition={(value) => onPosition(activeIndex, value)}
                      onError={onError}
                      onDuration={setDuration}
                    />
                  </Suspense>
                ) : <div className="media-unavailable"><FileText size={34} /><h2>Media link unavailable</h2><p>This lesson has no playable media URL in the catalog.</p></div>}
              </div>
              <div className="lesson-details">
                <div className="lesson-title-block"><div className="eyebrow">{course.sections[active?.sectionIndex]?.title}</div><h2>{active?.title}</h2><p className="lesson-metadata">{active?.type === "video" ? "Video · " : "PDF · "}{duration ? formatDuration(duration) : "Duration not supplied"} <span>·</span> Original filename and file size are not included in this catalog</p></div>
                <div className="lesson-actions">
                  <button className="icon-button" onClick={() => onSelectLesson(Math.max(0, activeIndex - 1))} disabled={activeIndex === 0} aria-label="Previous lesson"><ArrowLeft size={21} /></button>
                  <button className="outline-button" onClick={() => onToggleBookmark(activeIndex)}><Bookmark size={19} fill={bookmarks.has(courseLessonId(course.id, activeIndex)) ? "currentColor" : "none"} />{bookmarks.has(courseLessonId(course.id, activeIndex)) ? "Saved" : "Save lesson"}</button>
                  <button className={`complete-button ${completed.has(activeIndex) ? "done" : ""}`} onClick={() => onComplete(activeIndex)}>{completed.has(activeIndex) ? <Check size={18} /> : <Check size={18} />}{completed.has(activeIndex) ? "Completed" : "Mark complete"}</button>
                  <button className="icon-button" onClick={() => onSelectLesson(Math.min(flatLessons.length - 1, activeIndex + 1))} disabled={activeIndex >= flatLessons.length - 1} aria-label="Next lesson"><ArrowRight size={21} /></button>
                  <button className="outline-button" onClick={() => active && onDownloadFile(active)}><ArrowDownToLine size={19} /> Download file</button>
                </div>
              </div>
              <div className="player-tools">
                <div className="speed-tools"><span>Playback speed</span>{[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => <button key={value} className={speed === value ? "chosen" : ""} onClick={() => setSpeed(value)} aria-pressed={speed === value}>{value === 1 ? "Normal" : `${value}×`}</button>)}</div>
                <label className="autoplay-toggle"><input type="checkbox" checked={autoplay} onChange={(event) => setAutoplay(event.target.checked)} /><span className="toggle-track" /> Autoplay next</label>
              </div>
            </section>

            <aside className="curriculum-panel">
              <div className="curriculum-heading"><div><span className="eyebrow">COURSE CONTENT</span><h2>Curriculum</h2></div><span className="curriculum-count">{completed.size}/{flatLessons.length}</span></div>
              <div className="course-progress-line"><span style={{ width: `${flatLessons.length ? completed.size / flatLessons.length * 100 : 0}%` }} /></div>
              <div className="curriculum-filters">
                {["all", "video", "pdf", "saved", "remaining"].map((item) => <button key={item} className={lessonFilter === item ? "active" : ""} onClick={() => setLessonFilter(item)}>{item === "all" ? "All" : item === "video" ? "Videos" : item === "pdf" ? "PDFs" : item === "saved" ? "Saved" : "Remaining"}</button>)}
              </div>
              <div className="section-list">
                {(course.sections || []).map((section, sectionIndex) => {
                  const rows = sectionRows(sectionIndex, section.lessons || []);
                  const start = course.sections.slice(0, sectionIndex).reduce((sum, item) => sum + item.lessons.length, 0);
                  const sectionCompleted = section.lessons.filter((_, index) => completed.has(start + index)).length;
                  const isExpanded = Boolean(expanded[sectionIndex]) || Boolean(query) || lessonFilter !== "all";
                  return (
                    <div className="section-block" key={`${sectionIndex}-${section.title}`}>
                      <div className="section-heading-row">
                        <button className="section-heading" title={section.title} onClick={() => setExpanded((current) => ({ ...current, [sectionIndex]: !current[sectionIndex] }))} aria-expanded={isExpanded}>
                          {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}<span className="section-name">{section.title}</span><small>{sectionCompleted}/{section.lessons.length}</small>
                        </button>
                        <button className="section-download icon-button" onClick={() => onDownloadFolder(course.id, sectionIndex)} aria-label={`Download ${section.title} folder as ZIP`} title="Download section ZIP"><ArrowDownToLine size={19} /></button>
                      </div>
                      {isExpanded && (rows.length ? (
                        <VirtualizedList
                          items={rows}
                          rowHeight={48}
                          height={Math.min(432, Math.max(48, rows.length * 48))}
                          renderItem={({ item, index }) => (
                            <LessonRow
                              item={item}
                              index={index}
                              active={index === activeIndex}
                              completed={completed.has(index)}
                              bookmarked={bookmarks.has(courseLessonId(course.id, index))}
                              onSelect={onSelectLesson}
                              onToggleBookmark={onToggleBookmark}
                              onDownload={onDownloadFile}
                            />
                          )}
                        />
                      ) : <p className="empty-inline">No lessons match these filters.</p>)}
                    </div>
                  );
                })}
              </div>
            </aside>
          </div>
        </section>
      </main>
    </div>
  );
}
