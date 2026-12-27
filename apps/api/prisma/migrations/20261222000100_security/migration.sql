-- The API connects as asset_app. It owns no table, so Row Level Security always applies to it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'asset_app') THEN
    CREATE ROLE asset_app NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO asset_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO asset_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO asset_app;

-- The company of the current transaction. NULL when none is set, and then no row matches.
CREATE FUNCTION current_company_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.company_id', true), '')::uuid $$;

-- Every later migration that adds a company-owned table must call this for it.
CREATE FUNCTION enable_tenant_rls(target regclass) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON %s USING (company_id = current_company_id()) WITH CHECK (company_id = current_company_id())',
    target
  );
END
$$;
REVOKE ALL ON FUNCTION enable_tenant_rls(regclass) FROM PUBLIC;

SELECT enable_tenant_rls(c.oid::regclass)
FROM pg_class c
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'company_id' AND NOT a.attisdropped
WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace;

-- History and business records are never deleted.
REVOKE UPDATE, DELETE ON audit_logs FROM asset_app;
REVOKE DELETE ON companies, branches, users, assets, asset_assignments FROM asset_app;
REVOKE INSERT, UPDATE, DELETE ON permissions, backup_logs FROM asset_app;
-- Created by the migration tool; the API has no business there.
REVOKE ALL ON "_prisma_migrations" FROM asset_app;

CREATE FUNCTION forbid_asset_code_change() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.asset_code IS DISTINCT FROM OLD.asset_code THEN
    RAISE EXCEPTION 'asset_code can not be changed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER assets_code_is_fixed BEFORE UPDATE ON assets
FOR EACH ROW EXECUTE FUNCTION forbid_asset_code_change();

ALTER TABLE assets ADD CONSTRAINT assets_price_not_negative CHECK (purchase_price >= 0);
ALTER TABLE assets ADD CONSTRAINT assets_not_own_parent CHECK (parent_asset_id <> id);
ALTER TABLE users ADD CONSTRAINT users_have_login_name CHECK (email IS NOT NULL OR phone IS NOT NULL);

INSERT INTO permissions (id, module, action)
SELECT m || '.' || a, m, a
FROM unnest(ARRAY['assets','stickers','tickets','service_reports','parts_stock','gate_pass','transfer','scrap','reports','users']) AS m
CROSS JOIN unnest(ARRAY['view','add','edit','delete','approve','print','export']) AS a;
