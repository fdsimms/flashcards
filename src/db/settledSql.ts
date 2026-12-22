import { SETTLED_LOG_DAYS } from '../core/progress';

const DAYS_OUT = 'julianday(due) - julianday(reviewed_at)';

/** `settledInLog` (src/core/progress.ts) over the reviews table. tests/db/settledSql.test.ts runs both on the same answers. */
export const SETTLED_IN_LOG_SQL = `SELECT card_id FROM reviews WHERE state = 0 OR ${DAYS_OUT} >= ${SETTLED_LOG_DAYS} GROUP BY card_id`
  + ` HAVING MAX(CASE WHEN ${DAYS_OUT} >= ${SETTLED_LOG_DAYS} THEN reviewed_at END) >= COALESCE(MAX(CASE WHEN state = 0 THEN reviewed_at END), '')`;
