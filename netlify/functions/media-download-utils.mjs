const ALLOWED_HOSTS = new Set(["embed-ssl.wistia.com", "drive.google.com"]);

export function safeFilename(value, extension) {
  const clean = String(value || "lesson")
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 170) || "lesson";
  return /\.[a-z0-9]{2,6}$/i.test(clean) ? clean : `${clean}.${extension}`;
}

export function filenameFromHeader(value) {
  if (!value) return null;
  const extended = value.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (extended) {
    try {
      return decodeURIComponent(extended[1].trim().replace(/^"|"$/g, ""));
    } catch (error) {
      console.warn("The media host returned an invalid encoded filename.", error);
    }
  }
  const basic = value.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
  return basic ? (basic[1] || basic[2]).trim() : null;
}

export function contentDisposition(filename) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function providerDownloadUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("The media URL is invalid.");
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) throw new Error("This media provider is not supported.");
  if (url.hostname === "embed-ssl.wistia.com" && !/^\/deliveries\/[a-f0-9]+\.bin$/i.test(url.pathname)) {
    throw new Error("This Wistia media URL is not supported.");
  }
  if (url.hostname === "drive.google.com") {
    const fileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1];
    if (!fileId) throw new Error("This Google Drive URL is not a downloadable file.");
    return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
  }
  return url.href;
}

export function safeArchivePath(value) {
  return String(value || "untitled")
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim() || "untitled";
}
