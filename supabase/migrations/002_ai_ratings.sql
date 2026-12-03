-- AI-graded reputation: every paid call is rated 0-10 by an AI judge.
CREATE TABLE IF NOT EXISTS service_ratings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  service_id UUID REFERENCES services(id) ON DELETE CASCADE,
  payment_hash TEXT REFERENCES payments(payment_hash),
  score NUMERIC(4,2) NOT NULL CHECK (score >= 0 AND score <= 10),
  reason TEXT,
  rater TEXT NOT NULL DEFAULT 'ai-judge',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (payment_hash, rater)
);

CREATE INDEX IF NOT EXISTS idx_ratings_service ON service_ratings(service_id, created_at DESC);

ALTER TABLE service_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read ratings" ON service_ratings FOR SELECT USING (true);
-- Inserts happen with the service-role key only (no public insert policy).

-- Blend each new rating into the reputation score (exponential moving average),
-- so quality matters, not just payment volume.
CREATE OR REPLACE FUNCTION apply_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE reputation
  SET score = ROUND(0.8 * score + 0.2 * NEW.score, 2),
      last_updated = now()
  WHERE service_id = NEW.service_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_rating_created ON service_ratings;
CREATE TRIGGER on_rating_created
  AFTER INSERT ON service_ratings
  FOR EACH ROW EXECUTE FUNCTION apply_rating();

-- Payments: drop the public write-anything policy; only the service-role key
-- (which bypasses RLS) may write. Keep public reads for the live feed.
DROP POLICY IF EXISTS "Service role has full access to payments" ON payments;
CREATE POLICY "Public can read payments" ON payments FOR SELECT USING (true);

