# Todagi

Todagi is a cross-platform Expo app powered by **Firebase** (Auth, Firestore, Storage, Cloud Functions v2, Hosting), **Google Gemini API** (`gemini-3.5-flash-lite` chat, `gemini-3.1-flash-lite` rolling memory summary, `gemini-transcribe-1` STT), and **Google Voice TTS** (`gemini-3.8-flash-lite-tts`).

It supports **6 languages** (`ko`, `en`, `ja`, `zh-CN`, `id`, `es`) with separated UI language (`language`) and chat language (`chatLanguage`), optional translation hints, **48 Korean friends + 16 global friends (64 total)**, and text-only chat by default while enabling voice input (STT) and Google Voice TTS testing for the admin account (`kylieyoo55@gmail.com`).

## Run locally

1. Install Node.js LTS (22+ recommended).
2. Install dependencies:
   ```bash
   npm install
   cd functions && npm install && cd ..
   ```
3. Copy `.env.example` to `.env` and fill in your Firebase web app config values.
4. Run `npm run web` for the responsive web app or `npm start` for Expo Go.

Browse and onboarding work without Firebase configured. Sign-in, saved account data, AI chat, reports, admin editing, and admin voice testing require the Firebase setup below.

## Firebase setup

1. Create a Firebase project and enable:
   - **Authentication**: Google, Apple, and Email/Password providers
   - **Cloud Firestore**: Standard edition database
   - **Cloud Storage**: Default bucket for character photos
   - **Cloud Functions (v2)** (Blaze plan required for outbound API calls)
   - **Hosting** (optional, for serving the exported web bundle in `dist/`)
2. Set the Google Gemini API secret for Cloud Functions:
   ```bash
   firebase functions:secrets:set GEMINI_API_KEY
   ```
3. Build and deploy:
   ```bash
   cd functions && npm run build && cd ..
   npx expo export --platform web
   firebase deploy
   ```
4. Sign in with the admin account (`kylieyoo55@gmail.com`, verified email) and open **Admin** to seed the 56 bundled character profiles into Firestore with one click.

## Voice testing (Admin only)

- Regular users run in **text-only** mode (`ENABLE_VOICE_FOR_ALL = false`).
- The admin account (`kylieyoo55@gmail.com`) sees:
  - Voice-to-text microphone button next to the chat input (uses browser Web Speech API on Chrome/Edge or Google `gemini-transcribe-1` via `voiceStt` Cloud Function).
  - **Listen** button on assistant messages and **Sound / Auto-play voice** in Settings (uses Google Voice TTS `gemini-3.8-flash-lite-tts` via `voiceTts` Cloud Function).

## Build

- Web/PWA: `npm run web` / `npx expo export --platform web`
- Type check: `npm run typecheck`
- Functions build: `cd functions && npm run build`
- Android development build: `npx expo run:android`
- iOS development build (macOS with Xcode): `npx expo run:ios`
- Store builds: configure EAS Build with Apple and Google developer accounts, then run `eas build --platform all`.

## Current notes

- Guest preferences and conversations are stored on the current device.
- Keep `.env` out of source control and never expose `GEMINI_API_KEY` in client code or `EXPO_PUBLIC_*` variables.
- Portrait files are excluded from this repository; character cards use `assets/logo-mark.png` until photos are uploaded through the Admin screen.
