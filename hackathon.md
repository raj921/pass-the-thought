# Hackathon log

- **Project:** Pass the Thought
- **Event:** Build Break
- **What it does:** Splits a small language model across the phones in a classroom, so the class writes a story together one word at a time.
- **Live app:** https://pass-the-thought.vercel.app
- **Repo:** https://github.com/raj921/pass-the-thought
- **Frontend:** Vercel
- **Convex deployment:** https://valuable-octopus-89.convex.cloud
- **Components:** @convex-dev/rate-limiter
- **Partner stack:** convex, sentry
- **Convex features:** schema, indexes, realtime queries, mutations, internal mutations, actions, HTTP actions, scheduled functions, crons, components
- **Auth:** none
- **AI models:** stories15M (karpathy/tinyllamas), running in the browser
- **Started:** 2026-12-22T09:49:19Z
- **Last updated:** 2026-12-25T07:23:31Z

## Partner evidence

- **Convex:** holds each circle, passes the thought between devices, and shares the parts out again when somebody leaves (`convex/schema.ts`, `convex/stories.ts`, `convex/ring.ts`, `convex/members.ts`)
- **Sentry:** reports errors from the live app, including which circle a failed device was in (`src/instrumentation-client.ts`, `src/components/use-part.ts`, `src/app/global-error.tsx`)

## Log

### 2026-12-22 - before the first commit
Cut the model into 13 parts that separate devices can hold, and wrote the code
that runs a part in a web worker (`scripts/slice-model.ts`, `src/lib/model.ts`,
`src/lib/worker.ts`). Convex stores who holds which part, hands the thought to
the next device, and watches for devices that go quiet. When one does, its parts
move to somebody else and the story carries on from the same word
(`convex/stories.ts`, `convex/members.ts`, `convex/crons.ts`).

### 2026-12-25 - 20216b1
First commit. Redrew the circle as a chalkboard with 24 animals, gave the story
its own page, and replaced the code field with five letter boxes
(`src/components/ring.tsx`, `src/components/animals.tsx`, `src/components/home.tsx`).
Deployed the Convex backend to production.

### 2026-12-25 - f7195b0
Put the app live on Vercel (`vercel.json`).

### 2026-12-25 - eb82709
Turned Sentry on for the live app and confirmed that a test error arrived.
Helpers that run in a Daytona sandbox are written but switched off on the live
app, so Daytona is not in the partner stack (`convex/helpers.ts`).
