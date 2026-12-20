const baseUrl = import.meta.env.BASE_URL;
let catalogRequest;
let searchIndexRequest;
const courseRequests = new Map();

async function fetchJson(path) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
  }
  return response.json();
}

export function getCatalog() {
  if (!catalogRequest) {
    catalogRequest = fetchJson("api/catalog.json").catch((error) => {
      catalogRequest = undefined;
      throw error;
    });
  }
  return catalogRequest;
}

export function getCourse(courseId) {
  if (!courseRequests.has(courseId)) {
    const request = fetchJson(`api/courses/${encodeURIComponent(courseId)}.json`).catch((error) => {
      courseRequests.delete(courseId);
      throw error;
    });
    courseRequests.set(courseId, request);
  }
  return courseRequests.get(courseId);
}

export function getSearchIndex() {
  if (!searchIndexRequest) {
    searchIndexRequest = fetchJson("api/search-index.json").catch((error) => {
      searchIndexRequest = undefined;
      throw error;
    });
  }
  return searchIndexRequest;
}
