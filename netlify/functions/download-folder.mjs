import { Readable } from "node:stream";
import ZipStream from "zip-stream";
import { contentDisposition, filenameFromHeader, providerDownloadUrl, safeArchivePath, safeFilename } from "./media-download-utils.mjs";

function jsonError(message, status) {
  return Response.json({ error: message }, { status });
}

function appendEntry(zip, source, name) {
  return new Promise((resolve, reject) => {
    zip.entry(source, { name }, (error) => error ? reject(error) : resolve());
  });
}

export default async function downloadFolder(request) {
  if (request.method !== "GET") return jsonError("Use GET to download a folder archive.", 405);

  const requestUrl = new URL(request.url);
  const courseId = requestUrl.searchParams.get("courseId");
  if (!courseId || !/^[a-zA-Z0-9_-]+$/.test(courseId)) return jsonError("A valid course ID is required.", 400);

  const rawSectionIndex = requestUrl.searchParams.get("sectionIndex");
  const sectionIndex = rawSectionIndex === null ? null : Number(rawSectionIndex);
  if (sectionIndex !== null && (!Number.isInteger(sectionIndex) || sectionIndex < 0)) {
    return jsonError("The section index is invalid.", 400);
  }

  let course;
  try {
    const courseUrl = new URL(`/api/courses/${encodeURIComponent(courseId)}.json`, requestUrl);
    const response = await fetch(courseUrl, { signal: request.signal });
    if (!response.ok) return jsonError("The course archive manifest could not be loaded.", 404);
    course = await response.json();
  } catch (error) {
    console.error("Could not load the course archive manifest.", error);
    return jsonError("The course archive manifest could not be loaded.", 502);
  }

  if (!Array.isArray(course.sections) || !course.sections.length) {
    return jsonError("This course has no downloadable sections.", 404);
  }
  if (sectionIndex !== null && !course.sections[sectionIndex]) {
    return jsonError("The requested section does not exist.", 404);
  }

  const sections = sectionIndex === null
    ? course.sections.map((section, index) => ({ section, index }))
    : [{ section: course.sections[sectionIndex], index: sectionIndex }];
  const lessons = sections.flatMap(({ section, index }) =>
    (section.lessons || []).map((lesson) => ({ lesson, section, sectionIndex: index })),
  );
  if (!lessons.length) return jsonError("This folder contains no downloadable files.", 404);

  for (const { lesson } of lessons) {
    if (!lesson.url || !["video", "pdf"].includes(lesson.type)) {
      return jsonError(`"${lesson.title || "An item"}" is missing a supported downloadable file.`, 422);
    }
    try {
      providerDownloadUrl(lesson.url);
    } catch (error) {
      return jsonError(error.message, 422);
    }
  }

  const courseName = safeArchivePath(course.title);
  const archiveName = sectionIndex === null
    ? `${courseName}.zip`
    : `${safeArchivePath(course.sections[sectionIndex].title)}.zip`;
  const zip = new ZipStream({ forceZip64: true, zlib: { level: 0 } });

  (async () => {
    try {
      for (const { lesson, section } of lessons) {
        const sourceUrl = providerDownloadUrl(lesson.url);
        const upstream = await fetch(sourceUrl, { redirect: "follow", signal: request.signal });
        if (!upstream.ok || !upstream.body) {
          throw new Error(`The media provider returned HTTP ${upstream.status} for "${lesson.title}".`);
        }

        const extension = lesson.type === "pdf" ? "pdf" : "mp4";
        const filename = filenameFromHeader(upstream.headers.get("content-disposition"))
          || safeFilename(lesson.title, extension);
        const entryPath = `${courseName}/${safeArchivePath(section.title)}/${safeArchivePath(filename)}`;
        await appendEntry(zip, Readable.fromWeb(upstream.body), entryPath);
      }
      zip.finalize();
    } catch (error) {
      console.error("The folder archive stream failed.", error);
      zip.destroy(error);
    }
  })();

  const headers = new Headers({
    "Content-Type": "application/zip",
    "Content-Disposition": contentDisposition(archiveName),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(Readable.toWeb(zip), { status: 200, headers });
}
