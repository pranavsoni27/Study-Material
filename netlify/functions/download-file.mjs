import { contentDisposition, filenameFromHeader, providerDownloadUrl, safeFilename } from "./media-download-utils.mjs";

export default async function downloadFile(request) {
  const requestUrl = new URL(request.url);
  const rawUrl = requestUrl.searchParams.get("url");
  const requestedName = requestUrl.searchParams.get("name");
  const type = requestUrl.searchParams.get("type");

  if (!rawUrl || !requestedName || !["video", "pdf"].includes(type)) {
    return Response.json({ error: "A media URL, filename, and valid file type are required." }, { status: 400 });
  }

  let sourceUrl;
  try {
    sourceUrl = providerDownloadUrl(rawUrl);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }

  let upstream;
  try {
    upstream = await fetch(sourceUrl, { redirect: "follow", signal: request.signal });
  } catch (error) {
    console.error("Could not retrieve the source file.", error);
    return Response.json({ error: "The media provider could not be reached. Try again later." }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    return Response.json({ error: `The media provider returned HTTP ${upstream.status}.` }, { status: 502 });
  }

  const upstreamName = filenameFromHeader(upstream.headers.get("content-disposition"));
  const filename = upstreamName || safeFilename(requestedName, type === "pdf" ? "pdf" : "mp4");
  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") || (type === "pdf" ? "application/pdf" : "video/mp4"),
    "Content-Disposition": contentDisposition(filename),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);

  return new Response(upstream.body, { status: 200, headers });
}
