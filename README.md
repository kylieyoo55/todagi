# Todagi

Todagi is a cross-platform Expo app built from the supplied web design and PRD. It targets responsive web/PWA first and can also produce Android and iOS app builds.

## Run locally

1. Install Node.js LTS.
2. In this directory, run `npm install`.
3. Copy `.env.example` to `.env` and set the Supabase project URL and public publishable (or anon) key.
4. Run `npm run web` for the responsive web app or `npm start` for Expo Go.

Browse and onboarding work without Supabase. Sign-in, saved account data, AI chat, reports, and admin operations require the Supabase setup below; the app reports missing configuration rather than pretending those operations succeeded.

## Supabase setup

1. Create a Supabase project.
2. Install the Supabase CLI and run `supabase link`.
3. Run `supabase db push` and `supabase db seed` from this directory.
4. Configure Google and Apple providers in Supabase Auth. Add the OAuth callback URLs shown by Supabase to each provider.
5. Add server-only AI provider credentials with `supabase secrets set`. Never put service-role keys or AI provider keys in `.env`, source code, or `EXPO_PUBLIC_*` variables.
6. Deploy the Edge Functions with `supabase functions deploy`.

The migration grants the administrator role only to verified users whose email is enabled in the server-protected `admin_allowlist`. Before applying it, replace the reserved `.invalid` placeholder with the administrator's verified email. Do not commit personal emails or passwords.

## Build

- Web/PWA: `npm run web`
- Android development build: `npx expo run:android`
- iOS development build (macOS with Xcode): `npx expo run:ios`
- Store builds: configure EAS Build with the application's Apple and Google developer accounts, then run `eas build --platform all`.

Store signing, OAuth provider credentials, privacy-policy/legal review, and store review are owner-controlled release steps; an app build alone does not publish to either store.

## Current implementation notes

- Guest preferences and conversations are stored on the current device.
- The 48 friend profiles are bundled as seed data. Portrait files are intentionally excluded from this public repository; character cards use the app icon as a temporary placeholder.
- The first four photos for the chosen friend group are prefetched during the final onboarding step; other groups are not downloaded in the background. Uploaded non-GIF photos wider than 720px are resized when saved; older uploads must be re-uploaded to be resized.
- Google/Apple OAuth uses Supabase's provider configuration and the `todagi` deep-link scheme.
- This project does not include credentials. Keep `.env` out of source control.
