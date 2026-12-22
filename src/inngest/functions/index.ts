import type { InngestFunction } from 'inngest'

import { appealBatchWrapper } from './appealBatchWrapper'
import { appealIntake } from './appealIntake'
import { appealReview } from './appealReview'
import { vetAppeal } from './vetAppeal'

/**
 * Every Inngest function exported here is registered at `/api/inngest`.
 *
 * Flow:
 * `appeal/vet.requested` → `appealIntake` (debounce + priority)
 *   ├─ priority=true  → `appeal/review.execute` → `vetAppeal`
 *   └─ priority=false → `appeal/vet.batched` → `appealBatchWrapper` → `appeal/review.execute` → `vetAppeal`
 * `vetAppeal` invokes `appealReview` (`appeal/subcommittee.requested`).
 */
export const functions: InngestFunction.Like[] = [
  appealIntake,
  appealBatchWrapper,
  vetAppeal,
  appealReview,
]
