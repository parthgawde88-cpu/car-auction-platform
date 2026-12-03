-- Step 3A: Controlled non-destructive schema update for public.showrooms
-- Target database: car_auction_db (PostgreSQL)
-- Preserves all existing tables, records, constraints, and indexes.

BEGIN;

ALTER TABLE public.showrooms
  ADD COLUMN IF NOT EXISTS pin_code VARCHAR(10),
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP(6);

COMMIT;
