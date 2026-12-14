# Online 1v1 — click-by-click setup

This guide takes Ragdoll Spirits' online 1v1 from "works on the free public servers" to "runs on your own
servers and connects nearly everyone". Do the parts in order. Each step says exactly what to click and what
you should see. You'll spend about 30–45 minutes and need no coding beyond pasting into one file.

> **What is already done in the code (you don't need to touch it):**
> - `js/net.js`: the PeerJS WebRTC connection, room codes, Quick Match, lockstep netcode, rematch and leave.
>   Tested here with two browsers: full best-of-3, rematch and leave, with no desync.
> - `js/platform.js`: every CrazyGames SDK v3 multiplayer call (`isInstantMultiplayer`, `inviteLink`,
>   `showInviteButton` / `hideInviteButton`, `getInviteParam`, `addJoinRoomListener`, `updateRoom`, `leftRoom`).
>   Each call is guarded, so the game also runs off CrazyGames.
> - `js/netconfig.js`: the **only** file you edit. It holds your server address and TURN settings.
> - `server/`: a ready-to-deploy signalling server (Node + PeerJS). Tested locally: `/health` returns `ok`,
>   and two browsers played a full match through it.
>
> **Note:** the CrazyGames developer docs could not be opened from the machine that wrote this guide.
> Button names on the CrazyGames portal (Part 5) follow the portal as it was last known. If a label
> differs slightly, look for the closest match.

---

## How it works (30-second version)

1. **Signalling server** (Part 1). The two players' browsers meet here to swap connection details. It
   carries no gameplay; it's just the introduction.
2. **STUN** (free, already set up: Google + Cloudflare). This tells each browser its public address so
   they can connect directly. About 85–90% of players connect this way.
3. **TURN relay** (Part 3). For the remaining 10–15% (strict mobile carriers, school and office
   firewalls), traffic goes through a relay. Without TURN those players see "couldn't connect".
4. **CrazyGames SDK** (Part 5). Adds the invite button and invite links, and lets a friend join your room
   directly from the CrazyGames page.

---

## Part 0 — What you need

- A GitHub account that can see this repository (you already have one).
- A web browser. Chrome is easiest.
- About 30 minutes.
- No credit card for the free tiers. One paid option is mentioned in Part 2, and it's optional.

---

## Part 1 — Deploy your signalling server on Render (free)

### 1.1 Create the Render account
1. Open **https://render.com** in your browser.
2. Click **Get Started** (top-right).
3. Click **GitHub** to sign up with your GitHub account.
4. GitHub shows "Authorize Render". Click the green **Authorize Render** button.
5. Render may ask for your name and what you'll build. Fill it in and click **Continue** or **Complete sign up**.
6. You land on the Render **Dashboard**.

### 1.2 (Easiest) Create it from the Blueprint, with no typing
The repo has a `render.yaml` file that fills in every setting for you, so nothing can be mistyped.
1. On the Dashboard, click **+ New** (top-right) → **Blueprint**.
2. Connect **Rag-Showdown** (see step 3 of 1.2b if it isn't listed) and click **Connect**.
3. **Blueprint Name**: `ragdoll-spirits`. **Branch**: the branch you play from (e.g. `main`).
4. Render shows one service, **ragdoll-spirits-peer**, with Root Directory `server`, Build `npm install`,
   Start `npm start`, plan Free and env `PEER_KEY=ragspirits`. Click **Deploy Blueprint** (or **Apply**).
5. Skip to **1.5** and wait for "Your service is live".

### 1.2b (Manual) Create the web service
1. On the Dashboard, click the **+ New** button (top-right).
2. In the dropdown, click **Web Service**.
3. Under "Source Code", choose **Git Provider** → **GitHub**.
   - If your repo isn't listed, click **Configure account** (or "Connect GitHub"). A GitHub page opens.
     Under **Repository access**, choose **Only select repositories**, pick **Rag-Showdown**, and click
     **Save** (or **Install**). Return to the Render tab; the repo now appears.
4. Click **Connect** next to **Rag-Showdown**.

### 1.3 Fill in the settings form (exact values)
| Field | What to enter |
|---|---|
| **Name** | `ragdoll-spirits-peer` (this becomes part of your URL) |
| **Project** | leave empty / default |
| **Language** (or Runtime) | **Node** |
| **Branch** | the branch you play from (e.g. `main`, or `claude/eloquent-noether-4f1bow`) |
| **Region** | the one closest to most players (e.g. **Oregon (US West)** or **Frankfurt (EU Central)**) |
| **Root Directory** | `server` (recommended; leaving it blank also works now, via the root `package.json`) |
| **Build Command** | `npm install`. That's **n-p-m**, not `nom`. Type it exactly or paste it. |
| **Start Command** | `npm start` |
| **Instance Type** | **Free** (see Part 2 about sleeping), or **Starter** (paid, never sleeps) |

### 1.4 Add the environment variable
1. Scroll to **Environment Variables**.
2. Click **+ Add Environment Variable**.
3. **NAME_OF_VARIABLE**: `PEER_KEY`. **value**: `ragspirits`.
   (You can pick any word, but then use the same word as `key` in Part 4.)
4. Optional, for extra lock-down: add `ALLOW_ORIGINS` with the value
   `https://www.crazygames.com,https://games.crazygames.com`. Leave this out at first. Add it only
   once everything works, because a wrong value blocks connections.

### 1.5 Deploy
1. Scroll to the bottom and click **Deploy Web Service**.
2. A log window scrolls. Wait for these lines:
   - `==> Build successful 🎉`
   - `signalling server on :10000 (key ragspirits)`. The port number may differ; that's fine.
   - `==> Your service is live 🎉`
3. At the top-left, under the service name, there's a URL like
   **`https://ragdoll-spirits-peer.onrender.com`**. Click the copy icon next to it.

### 1.6 Test it
1. Open a new browser tab and paste the URL with **`/health`** on the end:
   `https://ragdoll-spirits-peer.onrender.com/health`
2. You should see the word **`ok`**. ✅
3. Optional: `/stats` shows `{"online":0}`, the number of connected players.

If you see "Not Found", check that **Root Directory** is exactly `server` (Settings → Build & Deploy →
Root Directory → **Edit** → `server` → **Save Changes**, then **Manual Deploy** → **Deploy latest commit**).

---

## Part 2 — Keep the server awake

Render's **Free** instance goes to sleep after about 15 minutes with no traffic, and waking it takes
about 30–60 s. A player who opens Online during that time waits, or Quick Match times out once.
Pick one fix:

**Option A: free uptime ping (cron-job.org)**
1. Open **https://cron-job.org** → click **Sign up** → fill in email and password → confirm the email
   they send you → **Log in**.
2. Click **Create cronjob** (or **Cronjobs** → **Create cronjob**).
3. **Title**: `ragdoll peer keepalive`.
4. **URL**: `https://ragdoll-spirits-peer.onrender.com/health`
5. **Execution schedule**: choose **Every 10 minutes**. (Below Render's 15-minute sleep timer.)
6. Click **Create** (or **Save**).
7. After 10 minutes, open the job's **History**. It should show status **200 OK**.

**Option B: paid instance (simplest, most reliable)**
1. Render Dashboard → click your **ragdoll-spirits-peer** service → **Settings** (left menu).
2. Find **Instance Type** → click **Update** (or **Change**) → choose **Starter** → **Save Changes**.
   Starter never sleeps.

---

## Part 3 — Add a TURN relay (Metered, free tier)

### 3.1 Sign up
1. Open **https://www.metered.ca/stun-turn** → click **Sign Up** (or **Get Started for Free**).
2. Create the account with email or Google → verify your email if asked → **Log in**.
3. If it asks you to create an **App**, enter a name such as `ragdollspirits` and click **Create App**.
   Your app lives at `ragdollspirits.metered.live`.

### 3.2 Get the credentials URL
1. In the Metered dashboard left menu, click **TURN Server** (it may be under your app's name).
2. Make sure a credential exists. If the list is empty, click **Add Credential** → give it a label
   (`game`) → **Create**.
3. Look for the section called **"ICE Servers Array"** or **"Fetch credentials using the API"** /
   **"Instructions"**. It shows a URL like:
   `https://ragdollspirits.metered.live/api/v1/turn/credentials?apiKey=abc123...`
4. Click the **copy** icon next to that URL. Keep it for Part 4.
5. Test it: paste the URL into a new tab. You should see JSON starting with `[{"urls":"stun:...`.
   Seeing that JSON means it works. ✅

> Why a URL and not a username/password? The game fetches fresh credentials each time someone opens
> Online, so nothing long-lived is stored in the game's files. The free tier gives about 500 MB of relay
> traffic a month. Lockstep 1v1 sends very little data, so that's thousands of relayed matches.

---

## Part 4 — Point the game at your servers (edit one file)

1. On GitHub, open the repository → click the **`js`** folder → click **`netconfig.js`**.
2. Click the **pencil icon** (✏️ "Edit this file", top-right of the file view).
3. Change the `peerServer: null,` line to the following. Use your own Render host from Part 1.5, without
   `https://`:
   ```js
   peerServer: { host: 'ragdoll-spirits-peer.onrender.com', port: 443, path: '/peerjs', secure: true, key: 'ragspirits' },
   ```
4. Change the `turnFetchUrl: '',` line to your URL from Part 3.2, inside the quotes:
   ```js
   turnFetchUrl: 'https://ragdollspirits.metered.live/api/v1/turn/credentials?apiKey=abc123...',
   ```
5. Click **Commit changes…** (green, top-right) → leave "Commit directly to the branch" selected → click
   **Commit changes**.
6. **Bump the cache-buster** so players' browsers fetch the new file. In `index.html`, the script
   lines end in `?v=412`; change every `v=412` to `v=413`. On GitHub, open `index.html` → pencil →
   press **Ctrl+F** → find each `v=412` and change it → **Commit changes**. Do the same in
   `privacy.html` and `terms.html`.

### 4.1 Check the change worked before uploading
1. Open the game (from your hosting, or locally).
2. Press **F12** to open DevTools → click the **Console** tab.
3. Type `Net.info()` and press **Enter**.
4. You should see `{server: 'own', turn: true}`.
   - `server: 'public'` means `peerServer` is still `null`, or the file didn't save.
   - `turn: false` means the TURN URL is empty or wrong. Paste it into a tab again to check.

### 4.2 Two-player test
1. Open the game in **Chrome**, then in a second **Chrome Incognito** window (Ctrl+Shift+N) or another
   browser.
2. Window 1: **Online** → **Create Room**. A 4–6 letter code appears.
3. Window 2: **Online** → **Join** → type the code → **Join**.
4. Both windows should show the match intro within a few seconds. Play a round, then try **Rematch**
   and **Leave**.
5. Also try **Quick Match** in both windows at the same time. They should find each other.
6. To test TURN: have a friend on **mobile data** (not Wi-Fi) join your room. That is the case TURN
   exists for.

---

## Part 5 — Upload to CrazyGames with multiplayer on

### 5.1 Make the upload zip
1. On GitHub, open the repository → green **Code** button → **Download ZIP**.
2. Unzip it on your computer.
3. Open the unzipped folder. **Select only these items:**
   `index.html`, `privacy.html`, `terms.html`, `css/`, `js/`, `assets/` (if present), `favicon` files (if present).
   **Do not include** `server/`, `crazygames/`, `README.md` or `MULTIPLAYER_SETUP.md`. They aren't part of
   the game, and `server/` is deployed separately.
4. Right-click the selection → **Compress** (Mac) / **Send to → Compressed (zipped) folder** (Windows).
   Name it `ragdoll-spirits.zip`. `index.html` must be at the **top level** of the zip, not inside a
   subfolder.

### 5.2 Upload on the developer portal
1. Open **https://developer.crazygames.com** → **Log in** (create a developer account if you don't have one).
2. Click **Games** → **Add game** (or open your existing Ragdoll Spirits entry → **New version** / **Update**).
3. **Game type / engine**: **HTML5**.
4. **Upload**: drag `ragdoll-spirits.zip` into the upload box. Wait for the green check.
5. **Orientation**: Both / Landscape + Portrait (the game supports both; phones play in portrait).
6. **Mobile support**: **Yes** (touch controls are built in).
7. **Multiplayer**: tick **The game is an online multiplayer game**. Set **"Online with Friends" Lobby
   Size** to Min **2**, Max **2** (it's a 1v1). Tick **The game supports private lobbies** and **Joining through
   instant multiplayer launches the game in a private lobby**: an Instant Multiplayer launch opens a private
   room at once and shows the CrazyGames invite button, and the friend's invite link joins that room. The game
   answers all of this through `js/platform.js` and `js/ui.js`.
8. **Ads**: choose **No ads** / leave ad features off. The game contains no ad calls.
9. **Media** (cover images and trailers, from the repo's `crazygames/` folder):
   | Slot on the portal | File |
   |---|---|
   | Landscape cover 1920×1080 | `crazygames/cover-landscape-1920x1080.png` |
   | Portrait cover 800×1200 | `crazygames/cover-portrait-800x1200.png` |
   | Square cover 800×800 | `crazygames/cover-square-800x800.png` |
   | Landscape trailer | `crazygames/trailer-landscape-1920x1080.mp4` |
   | Portrait trailer | `crazygames/trailer-portrait-1080x1680.mp4` |
   Use the `-nologo` versions if the portal asks for art without the title text.
10. Click **Save**, then **Preview** (or **QA tool**).

### 5.3 Test on CrazyGames' preview
1. In the Preview / QA tool page, start the game and open **Online** → **Create Room**.
2. The CrazyGames **Invite** button should appear (in the CrazyGames frame or near the game). Click it.
   It copies an invite link.
3. Paste the link into a **different browser** (or Incognito). The game should open **straight into your
   room** (this is `getInviteParam` / `addJoinRoomListener` at work).
4. Play a round. When you **Leave**, the invite button disappears (`hideInviteButton` / `leftRoom`).
5. When everything works, click **Submit for review** (or **Publish**).

---

## Part 6 — Troubleshooting

| What you see | Cause | Fix |
|---|---|---|
| Render log: `bash: line 1: nom: command not found` then **Build failed** | The Build Command was typed as `nom install` | Render → your service → **Settings** → **Build & Deploy** → **Build Command** → **Edit** → `npm install` → **Save Changes** → top-right **Manual Deploy** → **Deploy latest commit**. Or delete the service and use the Blueprint (1.2). |
| Render log: `npm error enoent Could not read package.json: … /opt/render/project/src/package.json` | **Root Directory** was left blank, and the deployed commit is older than the root `package.json` fix | Either update `main` to the latest commit (the repo root now has a `package.json` that installs and starts the server, so a blank Root Directory works), or set Render → **Settings** → **Build & Deploy** → **Root Directory** → **Edit** → `server` → **Save Changes**. Then **Manual Deploy** → **Deploy latest commit**. |
| Render log: `Using Node.js version 26…` and odd install errors | An old commit without the Node pin | Pull the latest commit (it pins Node 22 in `server/package.json` and `render.yaml`), then **Manual Deploy** → **Deploy latest commit**. |
| "Couldn't reach the server" right away | Render service asleep or wrong host | Open `…/health`. If it takes 30 s and then says `ok`, do Part 2. Check `host` has no `https://` and no trailing `/`. |
| Room code works but the match never starts ("connecting…" then fail) | NAT blocks a direct connection, no TURN | Do Part 3 + 4; check `Net.info().turn === true`. |
| `Net.info()` says `public` | `netconfig.js` not updated in the build you're running | Re-check Part 4 step 3, bump `v=`, hard-reload (Ctrl+Shift+R). |
| Works locally, not on CrazyGames | `ALLOW_ORIGINS` set too narrowly | Remove `ALLOW_ORIGINS` on Render (Environment → delete → **Save Changes**), redeploy. |
| Render log shows `Invalid key` | `PEER_KEY` ≠ `key` in `netconfig.js` | Make both the same word. |
| Metered URL shows `{"error":...}` | Wrong / deleted API key | Metered → TURN Server → copy the URL again. |
| Invite button doesn't show on CrazyGames | Multiplayer features not enabled on the portal | Part 5.2 step 7, save, re-open Preview. |

**Quick self-test URL (advanced):** you can point a single browser tab at any PeerJS server without
editing files by adding
`?peerhost=HOST&peerport=443&peerpath=/peerjs&peersecure=1&peerkey=ragspirits` to the game URL.
STUN/TURN stay on.

---

## Costs at a glance
- Render Free + cron-job.org ping: **$0** (an occasional slow first connect is possible).
- Render Starter: about **$7/month**, never sleeps.
- Metered TURN free tier: **$0** up to about 500 MB of relay per month. Lockstep 1v1 uses very little.
