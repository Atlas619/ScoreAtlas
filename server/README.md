# The ScoreAtlas server (atlas619.com)

One rented computer runs three things:

- **the website**, https://atlas619.com (the files in `site/`);
- **the music reader**, https://api.atlas619.com: the app sends it a PDF, it reads the notes with
  [Audiveris](https://github.com/Audiveris/audiveris) 5.9.0 with 33 fixes of our own (`audiveris-patches/`, each file
  says what it fixes) and sends back the sheet music (`reader.mjs`, built into a Docker image by `Dockerfile`; reader
  version 17, shown by `/v1/health`);
- **Caddy**, which gets and renews the HTTPS certificates by itself (`Caddyfile`).

Once it's set up, the server updates itself: every 15 minutes it checks GitHub, so a change on `main` reaches
the website within 15 minutes and the reader within about half an hour (it rebuilds only when its own files changed).

## Setting it up (about an hour, most of it waiting)

These are the steps for atlas619.com. For a server of your own, put your own domain in its place everywhere below, add
your app's address to `ORIGINS` in the server's `.env`, and change the reader's address in `reader.js`.

### 1. Buy the domain

At [Cloudflare](https://www.cloudflare.com/products/registrar/), [Porkbun](https://porkbun.com) or
[Namecheap](https://www.namecheap.com): buy the domain (about $10–15 a year). Turn on
auto-renew. You don't need any extras they offer (email, hosting, "privacy" is usually free and fine to keep).

### 2. Rent the server

[Hetzner Cloud](https://www.hetzner.com/cloud) is the recommendation (good value, simple):

1. Make an account (they may ask for ID or a small prepayment the first time).
2. **Create a project**, then **Add Server**:
   - **Location:** Hillsboro, OR (US West), or Ashburn, VA (US East).
   - **Image:** Ubuntu 24.04.
   - **Type:** aim for **8 GB of memory** (reads two pieces at once); 4 GB works too (one at a time). Hetzner's US
     locations cost much more than its European ones; a German or Finnish location is fine, since distance doesn't
     matter for this. The setup fits itself to the memory.
   - **SSH key:** if you don't have one, skip it; Hetzner emails a root password instead.
   - **Name:** `scoreatlas`.
3. Click **Create & Buy**. Write down the server's **IPv4 address** (four numbers like `5.78.123.45`).

(DigitalOcean, Vultr or Linode work the same way: Ubuntu 24.04, 4 CPUs, 8 GB.)

### 3. Point the domain at the server

At the company where you bought the domain, open its **DNS** settings and add three records, each with the server's
IPv4 address:

| Type | Name | Value |
|---|---|---|
| A | `@` (or leave empty: the domain itself) | the server's IPv4 address |
| A | `www` | the same address |
| A | `api` | the same address |

On Cloudflare, set each one to **DNS only** (the gray cloud, not orange). Changes usually work within minutes.

### 4. Run the setup

On a Mac: open **Terminal** and type (with your server's address):

```bash
ssh root@5.78.123.45
```

Type `yes` if asked, then the root password from Hetzner's email (nothing shows while you type; that's normal). If it
asks you to choose a new password, do. You're now typing on the server. Paste this one line and press Return:

```bash
curl -fsSL https://raw.githubusercontent.com/Atlas619/ScoreAtlas/main/server/setup.sh | bash -s atlas619.com
```

It installs everything and builds the reader. The first time takes **10 to 20 minutes**. When it says **Done**, open
these in Safari:

- https://atlas619.com: the website
- https://api.atlas619.com/v1/health: should show `{"ok":true,...}`

Type `exit` to leave the server.

## Later

- **Updates** happen by themselves. To force one now: `ssh root@ADDRESS`, then `/opt/scoreatlas/server/update.sh`.
- **Is it working?** https://api.atlas619.com/v1/health shows how many pieces are waiting or being read.
- **Logs** (no names or files are logged): `cd /opt/scoreatlas/server && docker compose logs --tail 50 reader`.
- **Limits** (in `/opt/scoreatlas/server/.env`, then `docker compose up -d`): `WORKERS` (pieces read at once; setup
  picks 2 with 8 GB of memory, 1 with 4 GB, and the matching `JAVA_OPTS` memory), `DAILY_JOBS` (pieces a day per iPad, default 10), `DAILY_PAGES` (default 200), `MAX_PAGES` (per PDF, default
  60), `MAX_MB` (default 40).
- **Cost:** the server bill (about $15 to $40 a month, depending on the size and location) plus the domain (about $12 a year). Hetzner's console shows usage.
- **Security:** only SSH and the web are open (a firewall), Ubuntu installs security updates by itself, the reader
  runs as an ordinary user with no special permissions inside its container, and uploaded files are deleted within
  an hour.

## How the reader works

`reader.mjs` has no dependencies. Its addresses:

| Request | What it does |
|---|---|
| `POST /v1/read?name=` | takes a PDF (the body; header `X-ScoreAtlas-Device`), answers 202 with `{ id, pages, position }` |
| `GET /v1/jobs/:id` | `{ state: queued\|reading\|done\|failed, position, page, pages, files, error }`; the page comes from Audiveris's "Loaded image #N" |
| `GET /v1/jobs/:id/files/:name` | the MusicXML |
| `DELETE /v1/jobs/:id` | removes the job |
| `POST /v1/numbers` | reads printed bar numbers with Tesseract: `{ crops: [base64 PNG] }`, up to 400 small pictures of where lines of music start, gives `{ texts }`. The pictures are deleted at once |
| `GET /v1/health` | the reader's version and how busy it is |

A queue runs `WORKERS` Audiveris processes (`-batch -export`, at most 45 minutes each, memory from `JAVA_OPTS`).
`clean.mjs` first straightens and cleans the pages: drawn at 300 dpi, pencil marks taken out, pages with very small or
very large staff spacing redrawn at a size Audiveris reads. The straightening is the app's own; `layout.js` is a copy of
`engine/layout.js`, and `tests/reader-server.mjs` checks that they are equal. If nothing is read from the cleaned pages,
the original PDF is tried. `CLEAN=0` turns the cleaning off.

The PDF is deleted once it is read, and the job when it is fetched or `KEEP_MIN` (60) minutes after it ends. Everything
is deleted when the server starts.

Daily limits count per device and per internet address, in memory and with hashed keys. An address gets `IP_FACTOR` (4)
times as much as a device, for shared Wi-Fi. `DAILY_NUMBERS` (80) limits the bar-number requests. Pages may call the
reader from atlas619.com, atlas619.github.io, `capacitor://localhost` and, for tests, `http://localhost:8765`.

Tests: `node tests/reader-server.mjs` (with a stand-in Audiveris, `tests/fake-audiveris.sh`) and `tests/reader-app.cjs`
(the app with the reader). Measured with the real image: 4 clean pages in 43 s, a 3-page phone scan in 47 s.

## The test box

`testbox.mjs` takes practice sessions from test copies of the iPad app built with Xcode (Debug builds). The App Store app
and the website never send any.

Every request needs the header `X-ScoreAtlas-Test` (or `Authorization: Bearer`) with the password. The first password
ever sent claims the box, and only its SHA-256 is kept, in `DATA/test/key`; to start over, delete that file on the server.
Any other password gets 403, none gets 401.

| Request | What it does |
|---|---|
| `PUT /v1/test/sessions/:id/files/:name` | saves a file: at most 12 MB a file, 400 MB a session, 2 GB in all |
| `POST /v1/test/sessions/:id/done` | takes the manifest. Every file must have arrived whole, or the answer is 409. With `?wait=1`, as in the iPad's background sending, the manifest waits (202) and the session is listed once the last file arrives, so files may come in any order |
| `GET /v1/test/sessions` | lists the finished sessions |
| `GET /v1/test/sessions/:id/files/:name` | gives a file |
| `DELETE /v1/test/sessions/:id` | removes a session |

Sessions older than 14 days are deleted. The box is in the data volume and survives rebuilds.
`node tools/tester_fetch.mjs list | get ID | drive ID | delete ID` fetches the sessions. Test: `node tests/testbox-server.mjs`.
