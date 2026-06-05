# YouScout — MVP backend scaffold

Event-driven microservices backend for YouScout (a TikTok-style platform for
discovering football talent). This repository is the **socle** for the MVP: the
services and the worker that prove the core pipeline — *upload a video → an event
is published → a worker transcodes it → it appears in the feed* — end to end,
through a real message broker, with a database per service.

The architectural reasoning behind every choice here lives in the ADRs
(`YouScout-ADRs.md`); this README assumes them and focuses on running the system.

## What's inside

| Component | Tech | Role |
|---|---|---|
| `services/identity` | FastAPI + Postgres | accounts, OAuth (mocked), profile, JWT issuance |
| `services/video` | FastAPI + Postgres + MinIO | video metadata, presigned upload, playback URLs |
| `services/engagement` | FastAPI + Postgres | feed, likes, comments, ratings, follow, report |
| `services/admin` | Django + Postgres | back-office UI, dashboard, skill catalogue; projects other services via events |
| `workers/video_processing` | async consumer | transcoding (stubbed), emits `video.published` |
| `libs/common` | shared package | the event bus (RabbitMQ topic exchange) + JWT helpers |
| infra | RabbitMQ · Postgres · Redis · MinIO · Traefik | broker, per-service DBs, cache, object storage, gateway |

### How it maps to the architecture rules

- **R1** — all traffic enters through the **Traefik** gateway (`/identity`, `/video`, `/engagement`).
- **R2** — media bytes go client ↔ MinIO directly via **presigned URLs**, never through the gateway or broker.
- **R3** — **one database per service** (`youscout_identity`, `youscout_video`, `youscout_engagement`); no cross-DB access.
- **R4** — services communicate by **publishing events**, not by calling each other.
- **R5** — event consumers are **idempotent** (feed and status updates are keyed by `video_id`).

## Prerequisites

- Docker and Docker Compose v2 (`docker compose`)

## Run

```bash
cp .env.example .env
docker compose up --build
```

First boot pulls images and builds the services; the broker/DB healthchecks gate
startup so services wait for their dependencies.

Useful UIs once up:

| URL | What |
|---|---|
| http://localhost:8080 | API gateway (Traefik) |
| http://localhost:8000/admin/ | Back-office (Django admin) — login `admin` / `admin` |
| http://localhost:8000/dashboard/ | Platform dashboard (counts) |
| http://localhost:15672 | RabbitMQ management (guest / guest) |
| http://localhost:9001 | MinIO console (minioadmin / minioadmin) |

## Smoke test — prove the pipeline

This walks the showcase flow through the gateway. Requires `curl` and `jq`.

```bash
GW=http://localhost:8080

# 1. Register (Identity) -> JWT
TOKEN=$(curl -s -X POST $GW/identity/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"player@example.com","password":"secret","display_name":"Player One"}' \
  | jq -r .access_token)

# 2. Create a video record + get a presigned upload URL (Video)
CREATE=$(curl -s -X POST $GW/video/videos \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"description":"Free-kick practice #skills","hashtags":["freekick"],"skills":["shooting"]}')
VIDEO_ID=$(echo "$CREATE" | jq -r .video_id)
echo "video id: $VIDEO_ID"

# 3. (optional) upload real bytes — see note below about the MinIO hostname
#    UPLOAD_URL=$(echo "$CREATE" | jq -r .upload_url); curl -s -X PUT --upload-file clip.mp4 "$UPLOAD_URL"

# 4. Mark upload complete -> emits video.uploaded (Video)
curl -s -X POST $GW/video/videos/$VIDEO_ID/complete -H "Authorization: Bearer $TOKEN"

# 5. The worker transcodes (~2s) and emits video.published.
sleep 4

# 6. The video now appears in the feed (Engagement built this from the event)
curl -s $GW/engagement/feed -H "Authorization: Bearer $TOKEN" | jq

# 7. And its status is "published" (Video reacted to the same event)
curl -s $GW/video/videos/$VIDEO_ID | jq '{id, status}'
```

If step 6 shows your video, the event-driven pipeline is working: Engagement
learned about the video purely through the `video.published` event, never by
calling the Video service. Watch the worker logs (`docker compose logs -f worker`)
to see the transcode → publish step.

> **Note on real uploads (step 3):** the presigned URL points at host `minio:9000`
> (the in-network name), which your host machine can't resolve by default. For an
> actual byte upload from the host, add `127.0.0.1 minio` to `/etc/hosts`. The
> pipeline demo above does **not** require this — `/complete` emits the event
> regardless, which is enough to prove the architecture.

> **Playing videos from a phone over ngrok:** presigned playback URLs are minted
> against `MINIO_PUBLIC_ENDPOINT`, so the host in the URL must be reachable from
> the device. Run a *second* ngrok tunnel to port `9000` (alongside the one for
> the gateway on `8080`), then set `MINIO_PUBLIC_ENDPOINT` to that tunnel's
> hostname (no scheme, e.g. `abcd-1234.ngrok-free.app`) and `MINIO_PUBLIC_SECURE=true`.
> Apply with `docker compose up -d --build video` and republish your clips. Note
> that videos created before this fix have a broken `videos/None.mp4` object key
> and won't recover — only newly published videos will play.

## Repository layout

```
youscout/
├── docker-compose.yml          # infra + services + gateway + worker
├── .env.example
├── libs/common/                # youscout_common: event bus + JWT (shared by all)
├── services/
│   ├── identity/               # FastAPI
│   ├── video/                  # FastAPI + MinIO
│   └── engagement/             # FastAPI (feed is a read model built from events)
├── workers/
│   └── video_processing/       # async consumer; transcode stub
└── infra/init-db.sql           # one database per service
```

## Deliberately stubbed or deferred (and why)

Consistent with the MVP cut (ADR-009 — start coarse, split under load):

- **Admin / back-office** — built as a Django service that projects users, videos,
  comments and reports from events into its own read models, manages the skill
  catalogue (emitting `skill.updated`), and offers deactivation actions that emit
  events. It's internal staff tooling, so it's exposed directly on port 8000 rather
  than through the public gateway (in production it would sit behind the gateway/VPN).
- **Real-time chat** — deferred entirely (ADR-007); stateful and orthogonal to discovery.
- **Real transcoding** — the worker stubs FFmpeg with a delay; the event flow is real.
- **CDN** — MinIO stands in for object storage; a CDN is the production delivery layer.
- **Moderation pipeline** — `report` emits an event; the review queue/worker is future work.
- **Redis** — provisioned for the feed cache, not yet wired (next optimisation).
- **Kafka** — RabbitMQ is the MVP broker; Kafka is the documented scale target.

## Next steps

1. Scaffold the Django **Admin** service consuming the existing events.
2. Replace the transcode stub with FFmpeg and produce a thumbnail.
3. Add the **Redis**-backed feed cache and follower fan-out.
4. Add a cross-platform **mobile** client (Flutter / React Native).
