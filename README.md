# Heard
Heard is a social music app I'm building around human-curated song discovery from a user's trusted network. It is designed as a transparent alternative to streaming recommendations that feel increasingly algorithmic, promotional, or disconnected from real human taste.

## The Problem
Streaming platforms have historically been one of my main sources of new music discovery. Over time, that experience has started to feel less trustworthy.

Recommendations are increasingly shaped by opaque ranking systems, promoted content, non-music media, and platform incentives that do not align with the listener's. As AI-generated music becomes more common, I am increasingly interested in discovery experiences that are rooted in people rather than automated recommendation systems.

In short, I wanted a better way to discover music human made music through people I trust.

## My solution
Heard is a space for human-to-human music recommendations. Users can follow people they trust, browse a chronological feed of song posts, sample tracks quickly, interact with posts, and jump into their streaming service of choice to hear the full track.

The app is designed with 5 main sections for navigation:
- queue
- discover
- new post
- saved
- profile

## Screenshots

<table>
  <tr>
    <td align="center">
      <img src="https://github.com/user-attachments/assets/110b2504-fd61-4930-b625-79e1b808fa97" width="260" alt="Queue screen" />
      <br />
      <sub><b>Queue</b> — chronological posts from followed users with music previews.</sub>
    </td>
    <td align="center">
      <img src="https://github.com/user-attachments/assets/1d472282-3113-4fb0-9a45-ca23f8827bd4" width="260" alt="Genre screen" />
      <br />
      <sub><b>Comments</b> — View comments, add comments, like comments.</sub>
    </td>
    <td align="center">
      <img src="https://github.com/user-attachments/assets/d94edb2e-199f-4e2b-8f8f-783a3f4b5fbc" width="260" alt="Create post screen" />
      <br />
      <sub><b>Open Full Track</b> — Select between Spotify and Apple Music to listen to full song.</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="https://github.com/user-attachments/assets/0c789e03-912d-445e-8ddf-d1759fc5044a" width="260" alt="Profile screen" />
      <br />
      <sub><b>Profile</b> — User posts, top genres, and social context.</sub>
    </td>
    <td align="center">
      <img src="https://github.com/user-attachments/assets/32538ff9-4772-487f-8202-e3ba645bdd53" width="260" alt="Genre screen" />
      <br />
      <sub><b>New Post</b> — Apple Music search, track selection, and caption entry.</sub>
    </td>
    <td align="center">
      <img src="https://github.com/user-attachments/assets/92c73d57-e3d0-4721-ab47-9c9193435d94" width="260" alt="Saved screen" />
      <br />
      <sub><b>Saved</b> — Posts a user has liked for later review.</sub>
    </td>
  </tr>
</table>


## <img width="20" height="20" alt="queue-icon-4" src="./apps/web/src/assets/queue-icon-4.png" /> &nbsp;Queue

The Queue is the main feed. It shows song recommendation posts from people the user follows.

Posts are presented chronologically and only from accounts the user has chosen to follow. This makes the feed transparent: users know why each post is being shown, and the experience is built around trust rather than opaque ranking.

The Queue UI takes inspiration from interaction patterns found in apps like Instagram Reels and TikTok: full-screen, swipeable, media-forward cards that are easy to browse quickly. The difference is the content model. Heard's feed is finite, chronological, and based on a user's chosen network rather than an engagement-optimized recommendation algorithm.

Each post card includes:

- Album artwork
- Audio preview playback
- Like and comment actions
- A button to open the full track in a streaming service
- Song and artist metadata
- Clickable genre badges
- User metadata with a link to open their profile
- The post caption

Tracks autoplay as the user scrolls, allowing them to quickly sample recommendations from people they trust, like, comment, save, open the full track elsewhere, and move on.

## <img width="20" height="20" alt="queue-icon-4" src="./apps/web/src/assets/search-icon-2.png" /> &nbsp;Discover

Discover is planned as the place where users can expand their trusted network and browse genre-based recommendation feeds.

If the Queue is built around people a user already follows, Discover is built around finding new people and musical interests worth following. It gives users a way to search for other accounts directly, browse genres represented on the platform, and find posts from people whose taste may overlap with their own.

The Discover UI is planned to include:

- User search by handle and display name
- A browsable list of genres represented across posts
- Genre pages that open into queue-style feeds
- Sorting options such as top of the week, month, and year

When a track is posted, Heard stores the track's genre data and associates those genres with the track. Genre badges then become navigation points throughout the app. A user can click a genre from Discover, from a post, or from a profile card to open a feed of posts containing tracks associated with that genre.

The goal is to make discovery transparent. Rather than hiding ranking behind an opaque recommendation model, genre feeds will expose clear sorting options so users understand why they are seeing what they are seeing. This gives new users a way to find music, posts, and people that match their interests even before they have built out a following list.

## <img width="20" height="20" alt="queue-icon-4" src="./apps/web/src/assets/new-post-icon-2.png" /> &nbsp;New Post

New Post is the flow for creating a music recommendation.

Users can search for a track, preview it, write a short caption, and publish it to their followers' queues. The goal is to make sharing a recommendation feel lightweight: a user should be able to find a song, add context, and post it without leaving the app.

The current New Post flow includes:

- Debounced Apple Music track search
- Search results with album artwork, track title, and artist name
- Inline audio preview playback
- Track selection
- Caption entry
- Post submission
- Queue/profile cache invalidation after posting

On the backend, creating a post does more than store a caption. When a user posts a track, Heard checks whether that track already exists in the database. If it does not, the API fetches Apple Music metadata, looks up a matching Spotify track by ISRC, stores normalized track data, associates genre metadata, and then creates the user's post.

This allows the post creation flow to stay simple for the user while the backend builds a richer catalog over time.

## <img width="20" height="20" alt="queue-icon-4" src="./apps/web/src/assets/saved-icon-2.png" /> &nbsp;Saved

Saved is the place for users to return to recommendations they liked.

A common problem with music discovery is that recommendations are easy to lose especially when exchange through services like sms. Someone may send a song, or mention an artist, but the moment often disappears before the listener has time to fully engage with it or go back to it.

In Heard, liking a post also acts as a lightweight save action. The Saved section will collect those liked posts so users can revisit tracks later, listen again, open them in their streaming service, or use them as a record of what caught their attention.

The goal is to make saving feel natural rather than requiring a separate organizational workflow.

## <img width="20" height="20" alt="queue-icon-4" src="./apps/web/src/assets/profile-icon.png" /> &nbsp;Profile

The Profile section gives each user a space to represent their taste and post/recommendation history.

A profile includes user identity, profile metadata, follower/following counts, post history, and top genres based on the music they share. Posts on a profile are displayed in a condensed format so other users can quickly scan someone's taste and decide whether they want to follow them. Clicking any of these posts brings a user into a queue style feed of posts from that user's profile.

Profiles are important to the trust model of Heard. A user should be able to look at someone's posts, genres, and taste patterns to quickly determine if that user aligns with their interests before adding them to their network.

## <img width="20" height="20" alt="queue-icon-4" src="https://github.com/user-attachments/assets/0850780b-6710-4293-9440-e8ef2c359de6" /> &nbsp;Supabase Database

Heard uses Supabase as the primary application database and authentication provider. The ERD is pictured below:

<img width="2151" height="1177" alt="Heard ERD" src="https://github.com/user-attachments/assets/90495c19-5b22-4df1-9da8-a806fb5a318a" />

The database is structured around users, profiles, posts, tracks, genres, comments, likes, follows, and track-genre relationships. The schema is designed to support a social music graph where users can post tracks, follow other users, interact with posts, save recommendations through likes, and browse music by genre.

Core tables include:

- `profile`: public user profile data linked to Supabase Auth users
- `post`: user-created music recommendation posts
- `track`: normalized track metadata and color data from Apple Music and Spotify
- `genre`: normalized genre records sourced from Apple Music metadata
- `track_genre`: join table connecting tracks to genres
- `follow`: user-to-user follow relationships
- `post_like`: post like records used for likes and saved posts
- `post_comment`: comments on posts
- `comment_like`: likes on comments

Supabase is also used for database-side behavior that keeps application data consistent without pushing all state management into the API layer.

Implemented database behavior includes:

- `set_updated_at` trigger function for maintaining `updated_at` timestamps
- `update_post_like_count` trigger function for keeping post like counts in sync
- `post_like_count_after_insert` and `post_like_count_after_delete` triggers
- `set_post_updated_at`, `set_profile_updated_at`, `set_track_updated_at`, `set_genre_updated_at`, and `set_post_comment_updated_at` triggers
- `get_user_top_genres` RPC function for calculating a user's top genres from their post history

The backend API calls Supabase from Cloudflare Workers using authenticated Supabase clients. Protected API routes validate the user's Supabase bearer token, then use that identity to fetch profile data, queue posts, liked-post state, and user-specific recommendation data.

This approach lets the app combine API-level orchestration with database-level consistency. The API handles third-party music lookups, track ingestion, and response formatting, while Supabase handles relational data, authentication, derived counters, timestamps, and genre aggregation.

## Current Status

Heard is currently in active development.

Implemented or partially implemented areas include:

- Supabase authentication
- Protected frontend routes
- Queue feed
- Profile page
- Saved Page
- Post creation flow
- Apple Music track search
- Track search preview
- Track metadata storage
- Spotify link enrichment
- Genre association
- Advanced UI color processing logic
- Audio preview playback
- Like and unlike actions
- Comment actions
- Shared TypeScript types
- Frontend and backend linting/typechecking
- Supabase hosted PostgreSQL database and schema
- Cloudflare Workers + Hono API

Some areas, including Discover, Saved, comments, and broader social features, are still being built.

The current goal is to continue developing Heard toward an initial iOS release using Capacitor, with Android and web releases planned afterward.

## Tech Stack

### Frontend

- React
- TypeScript
- Vite
- React Router
- TanStack Query
- Supabase client
- shadcn/ui-style components
- Radix UI / Vaul primitives
- Tailwind CSS utilities
- Lucide React icons
- Capacitor (Future)

### Backend

- Cloudflare Workers
- Hono
- TypeScript
- Supabase
- Apple Music API
- Spotify API
- Wrangler
- Firebase Messaging (Future)

### Monorepo

- npm workspaces
- Shared `@heard/types` package
- Separate frontend and backend applications

## Project Structure

```txt
apps/
  web/      React/Vite frontend
  api/      Hono API running on Cloudflare Workers

packages/
  types/    Shared TypeScript contracts
```

The frontend owns the user experience: routing, authentication state, queue UI, profile views, post creation, audio previews, and API calls.

The backend validates Supabase auth tokens, reads and writes application data through Supabase, fetches Apple Music metadata, enriches tracks with Spotify links, normalizes genres, and returns response data to the frontend.

The shared types package keeps app-level contracts consistent between the frontend and backend.

## Engineering Highlights
- Built a full-stack TypeScript monorepo with separate frontend, backend, and shared type workspaces
- Implemented Supabase authentication and protected React Router routes
- Designed a Supabase schema for profiles, posts, tracks, genres, follows, likes, comments, and track-genre relationships, with database triggers for counters/timestamps and an RPC function for top-genre aggregation
- Used TanStack Query for authenticated fetching, cache management, placeholder data, mutations, and optimistic like/unlike behavior
- Built a Hono API on Cloudflare Workers with route-level organization and Supabase auth middleware
- Integrated Apple Music search and track lookup for post creation
- Integrated Spotify lookup by ISRC to provide streaming-service links
- Implemented backend track ingestion that checks for existing records, fetches external metadata, stores normalized track data, and associates genres
- Implemented recursive genre ingestion that stores genre metadata and adds new genres until an existing ancestor is found
- Built a global audio preview system with a single audio instance, active post ownership, playback progress, mute state, and play/pause controls
- Used IntersectionObserver to auto-play and pause previews as queue posts enter and leave view
- Derived post visual styling from Apple Music artwork metadata and genre colors
- Added linting and typechecking across frontend and backend workspaces

## Quality Checks
The project includes linting, typechecking, and production build checks.
```text
npm run build:web
npm run lint:web
npm run typecheck:web
npm run lint:api
npm run typecheck:api
```
A root-level check script can be used to run the main validation suite:
```text
npm run check
```

## Local Development
Heard is not packaged as a plug-and-play open-source app. Running the full project locally requires Supabase configuration, Cloudflare Worker bindings, Apple Music credentials, and Spotify credentials. This is intended to be an public repo to display progress, but will be accessible through the app I will launch, and through the web after.

Basic setup:
```text
npm install
npm run dev:web
npm run dev:api
```

Required environment values include:
```text
VITE_API_URL
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
APPLE_MUSIC_TEAM_ID
APPLE_MUSIC_KEY_ID
APPLE_MUSIC_PRIVATE_KEY
SPOTIFY_CLIENT_ID
SPOTIFY_CLIENT_SECRET
```

### Google and Apple sign-in

In Supabase **Authentication → URL Configuration**, set the Site URL to the production web origin. Add the exact Heard `/auth/callback` URL for each web environment you use, such as `http://localhost:5173/auth/callback` for local Vite development. Keep the existing `/` redirect URLs for email confirmation. Configure your web host to serve the React app on direct requests to `/auth/callback`.

- For Google, create a Web application OAuth client in Google Auth Platform. Enter Heard's web origin under **Authorized JavaScript origins** and the callback URL shown by Supabase under **Authorized redirect URIs**. The Supabase callback normally ends in `/auth/v1/callback`. Save the client ID and secret in the Supabase Google provider settings. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- For Apple, associate a Services ID with the eligible app's primary App ID, then register the Supabase auth hostname and `/auth/v1/callback` URL in Apple Developer. Save the Services ID and the signed client secret in the Supabase Apple provider settings. Store the signing key securely and rotate the client secret before its six-month expiry. [Supabase Apple setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple)

Set `VITE_GOOGLE_SIGN_IN_ENABLED=true` and `VITE_APPLE_SIGN_IN_ENABLED=true` independently when building the web app. Each button is hidden by default. Enable a provider in a test environment first and complete a real sign-in before enabling it in production. Store the provider secrets in Supabase Auth.

### Password reset

In Supabase **Authentication → URL Configuration**, add Heard's exact `/reset-password` URL for each environment, such as `http://localhost:5173/reset-password`. For phone testing on a development project, set the Site URL to the desktop's LAN web origin, such as `http://192.168.1.10:5173`. Configure the web host to serve the React app on direct requests to `/reset-password` and `/forgot-password`.

In **Authentication → Email Templates → Reset Password**, use this template so the link opens Heard and can be used after the user submits the new password:

```html
<h2>Reset your Heard password</h2>
<p>Use this link to choose a new password for your Heard account.</p>
<p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Reset password</a></p>
<p>If you didn’t request a password reset, you can ignore this email.</p>
```

After saving the template, request a fresh email. The new link opens Heard directly and has a `token_hash` fragment. A link that starts with the Supabase `/auth/v1/verify` endpoint uses the default template and needs to be replaced by a fresh request after setup.

For development, request a reset for an existing email/password account whose address is also on the Supabase project team if you're using the built-in email service. Configure custom SMTP and disable email link tracking before public rollout. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp)

### Profile photo uploads

Set `CORS_ALLOWED_ORIGINS` on the deployed API to a comma-separated list of web app origins, including the port when applicable. Set `AVATAR_PUBLIC_BASE_URL` to the deployed Worker's HTTPS origin. To try uploads with test accounts, set `AVATAR_UPLOAD_MODE=allowlist` and set `AVATAR_UPLOAD_USER_IDS` to their comma-separated Supabase user IDs. The `authenticated` mode allows any signed-in user to upload. Leaving the mode unset disables uploads.

The local web app can point to the deployed API during testing. Set `VITE_AVATAR_UPLOADS_ENABLED=true` when building a hosted web app with the photo picker enabled. On **Continue**, `PUT /me/avatar` replaces the signed-in user's R2 image and saves its public URL to `profile.pfp_url`. The Worker serves the image from `/avatars/:filename`.

For fully local persistence tests, use a local Supabase database and set `AVATAR_PUBLIC_BASE_URL` to the local Worker origin in `apps/api/.dev.vars` with the upload mode and test user ID. Leave `HEARD_LOCAL_DEV` unset on deployed Workers.
