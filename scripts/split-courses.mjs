import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sourcePath = join(root, "data", "courses.json");
const outputRoot = join(root, "public", "api");
const courses = JSON.parse(await readFile(sourcePath, "utf8"));
const catalog = [];
const searchIndex = [];

await mkdir(join(outputRoot, "courses"), { recursive: true });

for (const [courseIndex, course] of courses.entries()) {
  const sections = (course.sections || []).map((section, sectionIndex) => ({
    title: section.title,
    count: (section.lessons || []).length,
    sectionIndex,
  }));
  catalog.push({
    id: course.id,
    title: course.title,
    poster: course.poster,
    total_lessons: course.total_lessons,
    total_sections: course.total_sections,
    language_key: course.language_key,
    language_name: course.language_name,
    language_tag: course.language_tag,
    sections,
  });

  for (const [sectionIndex, section] of (course.sections || []).entries()) {
    searchIndex.push([courseIndex, sectionIndex, -1, section.title]);
    for (const [lessonIndex, lesson] of (section.lessons || []).entries()) {
      searchIndex.push([courseIndex, sectionIndex, lessonIndex, lesson.title]);
    }
  }

  await writeFile(
    join(outputRoot, "courses", `${encodeURIComponent(course.id)}.json`),
    JSON.stringify(course),
  );
}

await writeFile(join(outputRoot, "catalog.json"), JSON.stringify(catalog));
await writeFile(join(outputRoot, "search-index.json"), JSON.stringify(searchIndex));
console.log(`Prepared ${courses.length} course records and ${searchIndex.length} search entries.`);
