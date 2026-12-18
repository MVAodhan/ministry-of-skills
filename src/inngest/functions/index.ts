import type { InngestFunction } from 'inngest'

import { phase0Ping } from './ping'

/**
 * Every Inngest function must be exported here so `/api/inngest` can register
 * it. `phase0Ping` is a placeholder so the app has at least one function to
 * sync; Phase 3 adds `vetSkill` and `spriteInspection`, Phase 4 adds the
 * batching wrapper.
 */
export const functions: InngestFunction.Like[] = [phase0Ping]
