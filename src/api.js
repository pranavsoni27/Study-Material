export async function fetchCourses(signal) {
  const response = await fetch(`${import.meta.env.BASE_URL}courses.json`, {
    signal,
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Could not load the course catalog (HTTP ${response.status}).`);
  }

  const courses = await response.json();
  if (!Array.isArray(courses)) {
    throw new Error("The course catalog has an unexpected format.");
  }

  return courses;
}
