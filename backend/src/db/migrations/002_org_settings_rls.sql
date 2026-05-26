-- Organization settings: utility rates and overdue threshold
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS water_rate NUMERIC(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS electricity_rate NUMERIC(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS overdue_threshold_days INT NOT NULL DEFAULT 30;

-- RLS policies for organizations table
-- app.organization_id is set per-query from the JWT claim before execution
CREATE POLICY org_isolation ON organizations
  FOR ALL
  USING (id = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.organization_id', true), '')::uuid);

-- RLS policies for users table
CREATE POLICY user_isolation ON users
  FOR ALL
  USING (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid);
