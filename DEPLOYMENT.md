# Deploying Anugraha Choir Songbook on Netlify + Supabase

## 1. Create Free Supabase Database
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** and run the contents of [`supabase/schema.sql`](./supabase/schema.sql).
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon / public key** (`SUPABASE_ANON_KEY`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`)

## 2. Deploy to Netlify
1. Push this project to GitHub (or drag-and-drop / connect via Netlify CLI).
2. In **Netlify → Site configuration → Build & deploy**:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
   (Netlify reads these automatically from `netlify.toml`.)
3. In **Netlify → Environment variables**, add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_ANON_KEY` = your Supabase anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase service_role key
   - `ADMIN_CODE` = your chosen administrator unlock passcode
   - `ADMIN_SESSION_SECRET` = any long random string (e.g. 32+ characters)
4. Trigger a deploy! On the first visit, the app automatically seeds all 13 Christmas songs into Supabase so every choir member sees them immediately.
