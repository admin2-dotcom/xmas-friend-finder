# 🎄 Xmas Friend Finder

A free Secret Santa web app for your office.

- **Admin** uploads the staff Excel sheet, clicks **Shuffle & Assign**, and shares one link or QR code.
- **Staff** scan the QR code and type their personal email. A gift box opens with confetti and *Jingle Bells* plays, revealing their Christmas friend.
- **Rules:** nobody gets themselves, no two people get each other, and people from the same department are avoided wherever possible.
- **Admin dashboard:** see who has whom and who has already looked, reassign people, export to Excel, change the password.

**Admin login:** set `ADMIN_USERNAME` and a strong `ADMIN_PASSWORD` in your deployment environment before the first login. Change the password after logging in (Admin → *Change admin password*).

---

## What you need (all free)

| Service | What it's for | Sign up |
|---|---|---|
| GitHub | Stores the code | https://github.com |
| Supabase | Database | https://supabase.com |
| Vercel | Hosts the website | https://vercel.com (sign in with GitHub) |

No coding is needed. Just follow the steps below. Takes about 15 minutes.

---

## Step 1: Create the database (Supabase)

1. Log in to Supabase → **New project**.
   - Name: `xmas-friend-finder`
   - Database password: anything (you won't need it here)
   - Region: **South Asia (Mumbai)** or whichever is closest
2. Wait about a minute for the project to finish setting up.
3. In the left menu open **SQL Editor** → **New query**.
4. Open the file `supabase/schema.sql` from this folder, copy everything, paste it in, and click **Run**. You should see "Success".
5. Go to **Project Settings → API** (or **Data API** / **API Keys**) and copy:
   - **Project URL**, e.g. `https://abcd1234.supabase.co`
   - **service_role** key (the *secret* one, not the anon/publishable one). If your project shows new-style keys, use the **secret key** (`sb_secret_…`).

> ⚠️ Keep the service_role / secret key private. It only goes into Vercel's settings, never into the code or a chat.

## Step 2: Put the code on GitHub

1. On GitHub click **+ → New repository**. Name it `xmas-friend-finder`, set it to **Private**, and click **Create repository**.
2. On the new repository page click **uploading an existing file**.
3. Drag in the project source files and folders (`app`, `components`, `lib`, `supabase`, `package.json`, etc.) and click **Commit changes**. Do not upload `.env` files or staff spreadsheets.

   *If you use Git instead:*
   ```bash
   git init && git add . && git commit -m "Xmas Friend Finder"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/xmas-friend-finder.git
   git push -u origin main
   ```

## Step 3: Put it online (Vercel)

1. Log in to Vercel with GitHub → **Add New… → Project** → **Import** your `xmas-friend-finder` repository.
2. Open **Environment Variables** and add these:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | Project URL from Step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key from Step 1 |
   | `ADMIN_USERNAME` | `admin` |
   | `ADMIN_PASSWORD` | A strong, unique password of your choice |
   | `JWT_SECRET` | Any long random text, at least 32 characters (e.g. mash the keyboard) |

3. Click **Deploy**. After 1–2 minutes you get a public address like `https://xmas-friend-finder.vercel.app`.
4. Go to **Settings → Environment Variables**, add `NEXT_PUBLIC_BASE_URL` = your address (e.g. `https://xmas-friend-finder.vercel.app`), then go to **Deployments** → **⋯** on the latest one → **Redeploy**. This makes the QR code point to the right place.

## Step 4: Run the event

1. Open `https://YOUR-ADDRESS/admin` and log in.
2. **Change the admin password** (bottom of the dashboard).
3. **Upload staff list.** Click *Download template* to get the format: `Name | Department | Mobile Number | Personal Email`. Fill it in, choose the file, check the preview, then click **Import**.
4. Click **Shuffle & Assign**.
5. **Share.** Click *Download QR* and put it on a poster or slide, or *Copy link* and send it on WhatsApp or email.
6. Staff open the link, type their personal email, and see their friend 🎁.
7. Watch the **Revealed / Not yet seen** numbers. Use **Reassign** if you need to change someone's friend. The dropdown only lists friends that keep the rules. Tell both affected people if they had already looked.

---

## How the matching works

Everyone is placed in one big circle: A → B → C → … → back to A. With 3 or more people, a circle can never give anyone themselves or pair two people with each other. The app tries thousands of circles and keeps the one with the fewest same-department links. If one department is more than half of all staff, a few same-department pairs can't be avoided. The dashboard tells you how many.

## Good to know

- **Privacy:** anyone who knows a colleague's personal email could look up that colleague's friend. Lookups are rate-limited to 10 per minute per device to stop guessing. Staff only ever see their friend's name and department, never phone numbers or emails.
- **Free plan limits:** Vercel's free Hobby plan is meant for non-commercial use; a one-off internal event is the typical use. Supabase pauses free projects after about a week with no activity. If that happens after the event, open the Supabase dashboard and click **Restore**.
- **Music:** The reveal plays `public/reveal-song.mp3` (Carol of the Bells). Make sure you are licensed to play it publicly. Delete that file to fall back to a built-in *Jingle Bells* (public domain, generated in the browser). Phones only play sound after a tap, which is why it starts when the employee presses **Reveal**.

## Run on your own computer (optional)

```bash
npm install
cp .env.example .env.local   # fill in your values
npm run dev                  # http://localhost:3000
npm test                     # checks the matching rules
```

## Project structure

```
app/
  reveal/page.tsx          Staff page (email → animation → friend + Jingle Bells)
  admin/login/page.tsx     Admin login
  admin/page.tsx           Admin dashboard (login check)
  admin/Dashboard.tsx      Upload, shuffle, QR, assignments table, reassign, export, settings
  api/reveal               Looks up a staff member's friend
  api/admin/*              Login, upload, shuffle, reassign, reset, password
lib/
  shuffle.ts               Matching algorithm + reassign rules
  shuffle.test.ts          Tests for the rules
  jingle.ts                Jingle Bells synthesiser (Web Audio)
  auth.ts                  Admin session (signed cookie) + password
  supabase.ts              Database connection (server only)
supabase/schema.sql        Database tables — run once in Supabase
sample-staff.xlsx          Example upload file
```
