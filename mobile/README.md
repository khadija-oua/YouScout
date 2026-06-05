# YouScout — mobile app (React Native / Expo)

Cross-platform mobile client for YouScout (requirement 5). It drives the showcase
flow against the API gateway: log in, publish a clip, watch it land in the feed,
play it, like and comment.

## Stack

- Expo (React Native) — runs on iOS and Android from one codebase
- `@react-navigation/native-stack` — screens
- `expo-image-picker` — pick a video from the gallery
- `expo-av` — video playback

## Prerequisites

- Node.js 18+
- The YouScout backend running (`docker compose up` in the backend repo)
- The Expo Go app on your phone, or an Android/iOS emulator

## Run

```bash
npm install
# Align native module versions to the installed Expo SDK (recommended):
npx expo install expo-image-picker expo-av expo-status-bar \
  @react-navigation/native @react-navigation/native-stack \
  react-native-screens react-native-safe-area-context
npx expo start
```

Then scan the QR code with Expo Go, or press `a` (Android emulator) / `i` (iOS simulator).

## IMPORTANT: point the app at your backend

The gateway runs on your computer at `http://localhost:8080`, but `localhost`
from a phone or emulator means the *device itself*, not your machine. Edit the one
line at the top of `src/api/client.js`:

| Running on | Set `API_BASE` to |
|---|---|
| Android emulator | `http://10.0.2.2:8080` (the default) |
| iOS simulator | `http://localhost:8080` |
| Physical phone (Expo Go) | `http://<YOUR_COMPUTER_LAN_IP>:8080` (e.g. `http://192.168.1.20:8080`) |

For real video **playback** on a physical device, the backend's presigned URLs
must also be reachable: start the backend with `MINIO_ENDPOINT` set to your LAN IP
instead of `minio:9000`. For the pipeline demo (video appearing in the feed), this
isn't required — `/complete` emits the event regardless of whether the bytes upload.

## Demo flow

1. **Create account** on the login screen (or log in).
2. Tap **+ Upload**, pick a video, add a description / hashtags / skills, **Publish**.
3. You're returned to the **Feed**. Pull to refresh after a couple of seconds — the
   worker transcodes and emits `video.published`, and the Engagement service adds it
   to the feed. This is the same event pipeline, now seen from a real UI.
4. Tap the video to **play** it, **like** it, and **comment**.

## Structure

```
youscout-mobile/
├── App.js                  # navigation, auth-gated routes
├── index.js                # Expo entry
├── src/
│   ├── api/                # client (gateway base URL + token), auth, videos, engagement
│   ├── context/            # AuthContext (in-memory session token)
│   └── screens/            # Login, Feed, Upload, VideoDetail
```

## Notes

- The session token is held in memory (lost on reload) — fine for the demo; add
  `expo-secure-store` for persistence later.
- Recording in-app (vs picking from gallery) can be added with `expo-camera`.
