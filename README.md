# Study Material

Study Material is a React/Vite learning dashboard built from the course records
in `data code.md`. The original source file is unchanged. The extracted catalog
is stored in `data/courses.json`; a build script produces a compact course index,
per-course lesson files, and a lazy search index under `public/api/`.

## Run locally

1. Install Node.js 18 or newer.
2. Run `npm install`.
3. Run `npm run dev`. The predev step generates the API files and Vite proxies
   single-file download requests through the same provider allowlist as Netlify.
4. Run `npm run build` to create the deployable `dist` folder.

## Deploy to Netlify

Deploy this project folder from a Git repository. Netlify reads `netlify.toml`:

- Build command: `npm run build`
- Publish directory: `dist`
- Function directory: `netlify/functions`

The Netlify catch-all rewrite serves the app for direct links such as
`/favorites` and `/course/<course-id>/<lesson-index>`, so refreshing a lesson
keeps that lesson open.

The site serves the catalog as static JSON and includes a serverless function
for single-file downloads. No API keys or separate server are needed for those
downloads.

## Included features

- 64 course batches and 36,161 video/PDF lesson records.
- Theme-aware colors, outline flame branding, accessible keyboard focus,
  responsive layouts, and saved theme preferences.
- Refresh-safe routes for dashboard sections and course lessons
  (`/course/<course-id>/<lesson-index>`), including browser Back/Forward support.
- Lazy course-detail loading, cached JSON requests, debounced search, course
  pagination, and virtualized lesson lists.
- Search, tracks, sorting, grid/list views, lesson filters, bookmarks,
  course favorites, completion, history, resume positions, playback speeds, and
  autoplay.
- Required account sign-in, email/password signup with email-code verification,
  Google/GitHub OAuth, per-account study-data sync, and an admin-managed
  allowlist.
- A server-enforced two-browser-device limit and rolling 30-day sessions.
  Remembered accounts store email addresses only, never passwords.
- Custom video controls, keyboard shortcuts, seek preview, volume, fullscreen,
  and picture-in-picture. Quality and subtitles are shown only when the
  catalog has those source files.
- An AI study assistant for explanations, quizzes, and study planning. It adds
  the current course/lesson context when one is open.

## Configure accounts and login

Authentication and account sync use Supabase. The UI intentionally stays behind
the sign-in gate until the backend is configured; there is no local or
email-only admin bypass.

1. Create a Supabase project and run [`supabase/schema.sql`](./supabase/schema.sql)
   in its SQL Editor. The schema enables row-level security for account study
   data and enforces a maximum of two active browser devices.
2. In Supabase Authentication settings, enable email confirmations and configure
   the confirmation email template to include `{{ .Token }}` so signups receive
   a code. Configure an SMTP sender for reliable delivery; provider trial/free
   limits and sending policies apply.
3. Enable Google and GitHub under Supabase Authentication providers. Create
   OAuth apps with each provider and use the callback URL shown by Supabase
   (usually `https://<project-ref>.supabase.co/auth/v1/callback`). Add the
   Netlify site URL with its `/**` path wildcard and
   `http://localhost:5173/**` to Supabase's allowed redirect URLs. OAuth returns
   to the currently opened app route. GitHub OAuth users need an email visible
   to the provider.
4. Add these environment variables to Netlify for the build and functions:
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public client settings)
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY` (server-side function settings)
   - `SUPABASE_SERVICE_ROLE_KEY` (server secret; never prefix it with `VITE_`)
   - `ADMIN_EMAILS` (optional comma-separated additional primary admins)
5. Redeploy after setting the variables. For local testing, copy
   `.env.example` to `.env.local` and fill it in. Keep real keys out of Git.

The built-in admin accounts are `pranavsoni2702@gmail.com` and
`parassoni2429y@gmail.com`. Admin mode is an unchecked request in the sign-in
form, not a way to grant privileges. The primary admin can add/remove other
admin emails in the account menu; the server checks admin status, and every user
must still authenticate through a verified password account or an enabled OAuth
provider. Admin Google sign-in avoids an email code because Google verifies the
identity.

To provision either built-in admin without public signup, create that user in
Supabase Authentication → Users → Add user, mark the email as confirmed, and
set a strong, unique password. Then sign in through the normal email/password
form. Do not use the email address as the password. Admin sessions still use
the same rolling 30-day inactivity limit; normal activity extends the session.

The device cap counts registered browser profiles. If two devices are active,
the next sign-in is blocked until the user signs out from an older device.
Authenticated activity extends the session by 30 days; after 30 days without
activity, the user must sign in again. Account study data is not deleted when a
session expires. The free Supabase tier and email/OAuth providers have quotas
and policies that can change; email sending and OAuth require provider setup.

## Download limitations

Course and section download buttons create a ZIP through the
`download-folder` Netlify Function. The archive is streamed, without buffering
all media in the browser, and contains a course/section folder structure.
Browser download progress and cancellation are handled by the browser.

The source catalog currently contains only videos and PDFs. Original filenames
are used when a provider returns them; otherwise the lesson title plus file
extension is used because the catalog has no original filename metadata.
Individual files and smaller section archives are the best fit for free
serverless hosting. Netlify imposes function duration and transfer limits, so
very large course-wide ZIPs can exceed the host's limits; this cannot be
removed by frontend code alone. If a ZIP fails, try downloading its sections
individually or use a server/archive host with longer streaming limits.

## Enable the AI assistant

The tutor uses Google's Gemini API from a server-side function; the key is
never sent to the browser. Create a Gemini API key and set `GEMINI_API_KEY` in
Netlify's site environment variables, then redeploy. For local testing, set
`GEMINI_API_KEY` in the environment before running `npm run dev`. Gemini
availability, quotas, and pricing are controlled by Google and may change; a
missing key or exhausted quota is reported in the assistant.

## Updating course data

Update `data/courses.json`, then run `npm run build`. The prebuild step writes
the catalog shards and search index automatically. Media availability remains
controlled by the original Wistia and Google Drive links.
