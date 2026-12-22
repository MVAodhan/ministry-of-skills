import { Inngest } from 'inngest'

/**
 * Single Inngest client for the app. The `id` must stay stable for the
 * lifetime of the app — it is how Inngest identifies this app when syncing.
 *
 * `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` are read from the environment
 * by the SDK. For local development against the Inngest Dev Server set
 * `INNGEST_DEV=1` (no keys required) and run `npx inngest-cli@latest dev`.
 */
export const inngest = new Inngest({ id: 'ministry-of-unbans' })
