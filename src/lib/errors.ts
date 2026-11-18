type DbError = { code?: string; message: string } | null | undefined;

// Raw Postgres/PostgREST messages that would mean nothing to a resident.
const TECHNICAL =
  /^(new row violates|new row for relation|permission denied|duplicate key|insert or update on table|update or delete on table|null value|value too long|invalid input|column|relation|function|JSON|Could not)/i;

/**
 * A message safe and useful to show a resident. Our own database rules raise
 * plain-English messages (e.g. "November 2026 is finalized..."); those are shown
 * as they are. Anything technical becomes a generic sentence for its error class.
 */
export function friendlyError(error: DbError): string {
  if (!error) return "Something went wrong. Please try again.";
  if (!TECHNICAL.test(error.message)) return error.message;
  switch (error.code) {
    case "42501":
      return "You don't have permission to do that.";
    case "23505":
      return "That already exists.";
    case "23503":
    case "23514":
    case "22001":
    case "22P02":
      return "Please check the details and try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}
