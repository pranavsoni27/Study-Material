export const STORAGE_KEY = "study-material-state-v2";
export const DEFAULT_STUDY_STATE = {
  completed: {},
  bookmarks: [],
  favorites: [],
  history: [],
  positions: {},
  volume: 1,
  speed: 1,
};

export function normalizeStudyState(value) {
  const state = { ...DEFAULT_STUDY_STATE, ...(value && typeof value === "object" ? value : {}) };
  state.favorites = Array.isArray(state.favorites)
    ? state.favorites.filter((courseId) => typeof courseId === "string")
    : [];
  state.bookmarks = Array.isArray(state.bookmarks) ? state.bookmarks : [];
  state.history = Array.isArray(state.history) ? state.history : [];
  state.completed = Object.fromEntries(
    Object.entries(state.completed && typeof state.completed === "object" ? state.completed : {})
      .map(([courseId, indexes]) => [
        courseId,
        Array.isArray(indexes) ? [...new Set(indexes.filter((index) => Number.isInteger(index) && index >= 0))] : [],
      ]),
  );
  state.positions = state.positions && typeof state.positions === "object" ? state.positions : {};
  return state;
}

export function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value == null ? fallback : JSON.parse(value);
  } catch (error) {
    console.error(`Could not read ${key} from local storage.`, error);
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Could not save ${key} to local storage.`, error);
    return false;
  }
}

export function courseLessonId(courseId, flatIndex) {
  return `${courseId}:${flatIndex}`;
}

export function countLessons(course) {
  return course.total_lessons
    ?? (course.sections || []).reduce((sum, section) => sum + (section.lessons || []).length, 0);
}
