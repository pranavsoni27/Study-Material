import React, { memo, useMemo } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Grid2X2,
  List,
  Play,
  Search,
  Sun,
  Moon,
  Flame,
  Bookmark,
  Heart,
  Sparkles,
} from "lucide-react";
import FlameLogo from "../components/FlameLogo.jsx";
import AccountMenu from "../components/AccountMenu.jsx";
import { countLessons } from "../utils/storage.js";

const TRACKS = [
  { key: "all", label: "All courses", icon: Grid2X2 },
  { key: "javascript", label: "JavaScript", icon: "JS" },
  { key: "cpp", label: "C++", icon: "C+" },
  { key: "java", label: "Java", icon: "J" },
  { key: "python", label: "Python", icon: "Py" },
  { key: "projects", label: "Projects", icon: Flame },
];

const CourseCard = memo(function CourseCard({
  course,
  index,
  completed,
  saved,
  recent,
  favorite,
  onOpen,
  onDownload,
  onToggleFavorite,
}) {
  const total = countLessons(course);
  const percent = total ? Math.round((completed / total) * 100) : 0;
  const TrackIcon = TRACKS.find((item) => item.key === course.language_key)?.icon;

  return (
    <article className="course-card">
      <button className="course-card-open" onClick={() => onOpen(course.id)} aria-label={`Open ${course.title}`}>
        <div className="course-cover">
          <img
            src={course.poster}
            alt=""
            width="480"
            height="270"
            loading={index < 6 ? "eager" : "lazy"}
            decoding="async"
          />
          <span className="course-track">{course.language_name || "Course"}</span>
          <span className="course-index">{String(index + 1).padStart(2, "0")}</span>
          <span className="cover-play"><Play size={26} fill="currentColor" /></span>
        </div>
        <div className="course-content">
          <h3 title={course.title}>{course.title}</h3>
          <p className="course-meta">{course.total_sections} sections <span>·</span> {total.toLocaleString()} lessons</p>
          <div className="course-progress-label">
            <span>{recent ? "In progress" : "Your progress"}</span>
            <strong>{percent}%</strong>
          </div>
          <div className="progress-track course-progress" aria-label={`${percent}% complete`}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <span className="course-open">{recent ? "Continue course" : "Start learning"} <ArrowRight size={17} /></span>
        </div>
      </button>
      <button className="course-download icon-button" onClick={() => onDownload(course.id)} aria-label={`Download ${course.title} folder as ZIP`} title="Download course ZIP">
        <ArrowDownToLine size={20} />
      </button>
      <button className={`course-favorite icon-button ${favorite ? "is-favorite" : ""}`} onClick={() => onToggleFavorite(course.id)} aria-label={`${favorite ? "Remove" : "Add"} ${course.title} ${favorite ? "from" : "to"} favorites`} aria-pressed={favorite} title={favorite ? "Remove from favorites" : "Add to favorites"}>
        <Heart size={20} fill={favorite ? "currentColor" : "none"} />
      </button>
      {saved && <span className="course-saved"><Bookmark size={15} fill="currentColor" /> Saved</span>}
      {TrackIcon && typeof TrackIcon !== "string" && <span className="sr-only">{course.language_name}</span>}
    </article>
  );
});

export default function DashboardPage({
  courses,
  filteredCourses,
  saved,
  section,
  track,
  trackCounts,
  query,
  sort,
  layout,
  pageSize,
  totalLessons,
  totalCompleted,
  onOpen,
  onDownloadFolder,
  onToggleFavorite,
  onSectionChange,
  onTrackChange,
  onQueryChange,
  onSortChange,
  onLayoutChange,
  onLoadMore,
  onClearFilters,
  theme,
  onToggleTheme,
  onOpenAI,
  onSearchShortcut,
  searchRef,
  storageError,
  searchError,
  onRetryStorageSync,
  accountEmail,
  isAdmin,
  onSignOut,
}) {
  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses]);
  const recent = saved.history[0];
  const recentCourse = recent ? courseById.get(recent.courseId) : null;
  const savedCount = saved.bookmarks.length;
  const completionPercent = totalLessons ? Math.round((totalCompleted / totalLessons) * 100) : 0;
  const visibleCourses = filteredCourses.slice(0, pageSize);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => { onSectionChange("all"); onTrackChange("all"); }} aria-label="Study Material home">
          <FlameLogo size={30} />
          <span>Study Material</span>
        </button>
        <p className="side-label">YOUR LIBRARY</p>
        <nav className="primary-nav" aria-label="Main navigation">
          {[
            { key: "all", label: "All courses", icon: Grid2X2, count: courses.length },
            { key: "history", label: "Recently studied", icon: Clock3, count: saved.history.length },
            { key: "saved", label: "Saved lessons", icon: Bookmark, count: savedCount },
            { key: "favorites", label: "Favorite courses", icon: Heart, count: saved.favorites.length },
          ].map(({ key, label, icon: Icon, count }) => (
            <button key={key} className={`nav-link ${section === key && track === "all" ? "selected" : ""}`} onClick={() => { onSectionChange(key); onTrackChange("all"); }}>
              <Icon size={21} strokeWidth={1.8} /><span>{label}</span><span className="nav-count">{count}</span>
            </button>
          ))}
        </nav>
        <p className="side-label track-label">LEARNING TRACKS</p>
        <nav className="track-nav" aria-label="Filter by learning track">
          {TRACKS.slice(1).map((item) => {
            const Icon = typeof item.icon === "string" ? null : item.icon;
            return (
              <button key={item.key} className={`nav-link ${track === item.key && section === "all" ? "selected" : ""}`} onClick={() => { onSectionChange("all"); onTrackChange(item.key); }}>
                {Icon ? <Icon size={21} strokeWidth={1.8} /> : <span className="track-icon">{item.icon}</span>}
                <span>{item.label}</span><span className="nav-count">{trackCounts[item.key] || 0}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="progress-card">
            <div className="progress-card-heading"><span>OVERALL PROGRESS</span><strong>{completionPercent}%</strong></div>
            <div className="progress-track"><span style={{ width: `${completionPercent}%` }} /></div>
            <p>{totalCompleted.toLocaleString()} of {totalLessons.toLocaleString()} lessons complete</p>
          </div>
          <button className="theme-control" onClick={onToggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
            {theme === "dark" ? <Sun size={21} /> : <Moon size={21} />}
            <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
          </button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs" aria-label="Breadcrumb"><span>Home</span><span aria-hidden="true">/</span><strong>{section === "history" ? "Recently studied" : section === "saved" ? "Saved lessons" : section === "favorites" ? "Favorite courses" : track === "all" ? "All courses" : TRACKS.find((item) => item.key === track)?.label}</strong></div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={20} aria-hidden="true" />
              <input ref={searchRef} value={query} onChange={(event) => onQueryChange(event.target.value)} onKeyDown={onSearchShortcut} placeholder="Search courses and lessons" aria-label="Search courses and lessons" />
              <kbd>/</kbd>
            </label>
            <button className={`topbar-action ${section === "favorites" ? "selected" : ""}`} onClick={() => { onSectionChange(section === "favorites" ? "all" : "favorites"); onTrackChange("all"); }} aria-label={`${section === "favorites" ? "Show all courses" : "Show favorite courses"} (${saved.favorites.length})`} title={`Favorite courses · ${saved.favorites.length}`}>
              <Heart size={21} fill={section === "favorites" ? "currentColor" : "none"} /><span>{saved.favorites.length}</span>
            </button>
            <button className="topbar-action ai-action" onClick={onOpenAI} aria-label="Open AI study assistant" title="AI study assistant"><Sparkles size={21} /><span>AI</span></button>
            <AccountMenu email={accountEmail} isAdmin={isAdmin} onSignOut={onSignOut} />
          </div>
        </header>

        <section className="dashboard">
          <div className="welcome-row">
            <div>
              <div className="eyebrow">YOUR LEARNING SPACE</div>
              <h1>{section === "history" ? "Pick up where you left off." : section === "saved" ? "Your saved lessons." : section === "favorites" ? "Your favorite courses." : "Make today a study day."}</h1>
              <p>A focused home for your courses, progress, and next steps.</p>
            </div>
            <div className="welcome-orbit" aria-hidden="true"><FlameLogo size={47} /></div>
          </div>

          <div className="stats-row">
            <div className="stat-card"><span className="stat-icon"><BookOpen size={22} /></span><div><strong>{courses.length}</strong><small>COURSE BATCHES</small></div></div>
            <div className="stat-card"><span className="stat-icon"><Play size={21} /></span><div><strong>{totalLessons.toLocaleString()}</strong><small>VIDEO &amp; PDF LESSONS</small></div></div>
            <div className="stat-card"><span className="stat-icon"><CheckCircle2 size={22} /></span><div><strong>{totalCompleted.toLocaleString()}</strong><small>LESSONS COMPLETED</small></div></div>
            <button className="stat-card saved-stat" onClick={() => { onSectionChange("saved"); onTrackChange("all"); }}><span className="stat-icon"><Bookmark size={22} /></span><div><strong>{savedCount}</strong><small>SAVED LESSONS</small></div><ArrowRight className="stat-arrow" size={19} /></button>
          </div>

          {recentCourse && section === "all" && track === "all" && !query && (
            <div className="continue-card">
              <div className="continue-art"><img src={recentCourse.poster} alt="" width="160" height="96" loading="lazy" /><Play size={24} fill="currentColor" /></div>
              <div className="continue-info"><span className="eyebrow">CONTINUE LEARNING</span><h2>{recentCourse.title}</h2><p>Resume your last lesson</p></div>
              <button className="primary-button" onClick={() => onOpen(recent.courseId, recent.flatIndex)}>Resume lesson <ArrowRight size={18} /></button>
            </div>
          )}

          <div className="catalog-heading">
            <div><div className="eyebrow">{section === "history" ? "YOUR RECENT ACTIVITY" : section === "saved" ? "SAVED LESSONS" : section === "favorites" ? "YOUR FAVORITE COURSES" : "EXPLORE YOUR LIBRARY"}</div><h2>{section === "history" ? "Recently studied" : section === "saved" ? "Courses with saved lessons" : section === "favorites" ? "Favorite courses" : track === "all" ? "All courses" : `${TRACKS.find((item) => item.key === track)?.label} courses`} <span>{filteredCourses.length}</span></h2></div>
            <div className="catalog-tools">
              <label className="sort-control"><span>Sort by</span><select value={sort} onChange={(event) => onSortChange(event.target.value)}><option value="sequence">Course order</option><option value="lessons">Most lessons</option><option value="title">Title A–Z</option><option value="recent">Recently studied</option></select></label>
              <div className="view-switch" role="group" aria-label="Course layout">
                <button className={layout === "grid" ? "active" : ""} onClick={() => onLayoutChange("grid")} aria-label="Grid view" aria-pressed={layout === "grid"}><Grid2X2 size={20} /></button>
                <button className={layout === "list" ? "active" : ""} onClick={() => onLayoutChange("list")} aria-label="List view" aria-pressed={layout === "list"}><List size={20} /></button>
              </div>
            </div>
          </div>

          {visibleCourses.length ? (
            <div className={`course-grid ${layout === "list" ? "list-layout" : ""}`}>
              {visibleCourses.map((course, index) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  index={index}
                  completed={(saved.completed[course.id] || []).length}
                  saved={saved.bookmarks.some((entry) => entry.startsWith(`${course.id}:`))}
                  recent={saved.history.some((entry) => entry.courseId === course.id)}
                  favorite={saved.favorites.includes(course.id)}
                  onOpen={onOpen}
                  onDownload={onDownloadFolder}
                  onToggleFavorite={onToggleFavorite}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state"><Search size={38} /><h2>No courses found</h2><p>Try a different search, track, or section.</p><button className="outline-button" onClick={onClearFilters}>Clear filters</button></div>
          )}
          {visibleCourses.length < filteredCourses.length && <button className="load-more-button" onClick={onLoadMore}>Load more courses <ArrowDownToLine size={19} /></button>}
          {storageError && <p className="storage-warning" role="status">{storageError}<button className="outline-button" type="button" onClick={onRetryStorageSync}>Retry sync</button></p>}
          {searchError && <p className="storage-warning" role="status">Search index unavailable: {searchError}</p>}
          <footer className="page-footer">Study Material <span>Your progress syncs to your account and is cached in this browser.</span></footer>
        </section>
      </main>
    </div>
  );
}
