CREATE TABLE parcels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES units(id),
  tenant_id UUID NOT NULL REFERENCES users(id),
  logged_by UUID NOT NULL REFERENCES users(id),
  photo_url TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'awaiting_pickup' CHECK (status IN ('awaiting_pickup', 'collected')),
  collected_by UUID REFERENCES users(id),
  collected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_parcels_organization_id ON parcels(organization_id, status);
CREATE INDEX idx_parcels_tenant_id ON parcels(tenant_id);

ALTER TABLE parcels ENABLE ROW LEVEL SECURITY;

CREATE POLICY parcel_isolation ON parcels FOR ALL
  USING (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid);
