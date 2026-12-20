import { Readable } from "node:stream";
import { defineConfig, loadEnv } from "vite";
import downloadFile from "./netlify/functions/download-file.mjs";
import downloadFolder from "./netlify/functions/download-folder.mjs";
import studyTutor from "./netlify/functions/study-tutor.mjs";
import deviceSession from "./netlify/functions/device-session.mjs";
import adminEmails from "./netlify/functions/admin-emails.mjs";

function localFunctions() {
  return {
    name: "local-netlify-functions",
    configureServer(server) {
      const endpoints = new Map([
        ["/.netlify/functions/download-file", downloadFile],
        ["/.netlify/functions/download-folder", downloadFolder],
        ["/.netlify/functions/study-tutor", studyTutor],
        ["/.netlify/functions/device-session", deviceSession],
        ["/.netlify/functions/admin-emails", adminEmails],
      ]);
      server.middlewares.use(async (request, response, next) => {
        try {
          const host = request.headers.host || "localhost";
          const url = new URL(request.url || "/", `http://${host}`);
          const handler = endpoints.get(url.pathname);
          if (!handler) return next();
          const method = request.method || "GET";
          const init = { method, headers: request.headers };
          if (method !== "GET" && method !== "HEAD") {
            const chunks = [];
            for await (const chunk of request) chunks.push(chunk);
            init.body = Buffer.concat(chunks);
          }
          const result = await handler(new Request(url, init));
          response.statusCode = result.status;
          result.headers.forEach((value, key) => response.setHeader(key, value));
          if (!result.body) {
            response.end();
            return;
          }
          Readable.fromWeb(result.body).pipe(response);
        } catch (error) {
          if (response.headersSent) response.destroy(error);
          else next(error);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  process.env.SUPABASE_URL = env.SUPABASE_URL || env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
  process.env.SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";
  for (const key of ["SUPABASE_SERVICE_ROLE_KEY", "ADMIN_EMAILS"]) {
    if (env[key]) process.env[key] = env[key];
  }
  return {
    plugins: [localFunctions()],
  };
});
