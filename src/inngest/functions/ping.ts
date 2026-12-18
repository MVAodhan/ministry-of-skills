import { inngest } from '../client'

/**
 * Phase 0 placeholder. It exists only because the Inngest Dev Server refuses to
 * sync an app with zero registered functions, which blocks the "Inngest can
 * sync" check in Milestone 0.1.
 *
 * Nothing sends `ministry/ping`, so it never runs unless you trigger it from
 * the dev server UI — which is a useful smoke test of the execution path
 * before Phase 3 lands.
 *
 * Phase 3 replaces this with `vetSkill` and `spriteInspection`; delete it then.
 */
export const phase0Ping = inngest.createFunction(
  { id: 'phase0-ping', triggers: { event: 'ministry/ping' } },
  async ({ step }) => {
    return step.run('noop', () => ({ ok: true, at: new Date().toISOString() }))
  },
)
