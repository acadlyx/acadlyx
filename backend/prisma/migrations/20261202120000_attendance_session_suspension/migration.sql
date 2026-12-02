-- Class cancellation is a session state and must not be counted as student absence.
ALTER TABLE "attendance_sessions"
  ADD COLUMN IF NOT EXISTS "isSuspended" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "suspensionReason" TEXT;
