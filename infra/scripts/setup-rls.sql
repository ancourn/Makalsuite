-- Multi-tenant PostgreSQL Row-Level Security (RLS) Setup
-- This script enables strict tenant data isolation

-- Enable RLS on all tables
ALTER TABLE app.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.tenant_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.audit_logs ENABLE ROW LEVEL SECURITY;

-- Create function to get current tenant from session
CREATE OR REPLACE FUNCTION app.get_current_tenant()
RETURNS uuid AS $$
BEGIN
  RETURN current_setting('app.current_tenant', true)::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get current user from session
CREATE OR REPLACE FUNCTION app.get_current_user()
RETURNS uuid AS $$
BEGIN
  RETURN current_setting('app.current_user', true)::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Tenant policies
CREATE POLICY tenant_isolation ON app.tenants
  FOR ALL TO app_user
  USING (id = app.get_current_tenant());

-- User policies - users can see their own data
CREATE POLICY user_self_access ON app.users
  FOR SELECT TO app_user
  USING (id = app.get_current_user());

CREATE POLICY user_self_update ON app.users
  FOR UPDATE TO app_user
  USING (id = app.get_current_user());

-- Tenant-User relationship policies
CREATE POLICY tenant_user_access ON app.tenant_users
  FOR ALL TO app_user
  USING (
    tenant_id = app.get_current_tenant() AND
    (user_id = app.get_current_user() OR EXISTS (
      SELECT 1 FROM app.tenant_users tu 
      WHERE tu.tenant_id = app.get_current_tenant() 
      AND tu.user_id = app.get_current_user() 
      AND tu.role IN ('admin', 'owner')
    ))
  );

-- Contact policies - tenant-scoped access
CREATE POLICY contact_tenant_access ON app.contacts
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Company policies - tenant-scoped access
CREATE POLICY company_tenant_access ON app.companies
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Deal policies - tenant-scoped access
CREATE POLICY deal_tenant_access ON app.deals
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Email policies - tenant-scoped access
CREATE POLICY email_tenant_access ON app.emails
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Document policies - tenant-scoped access
CREATE POLICY document_tenant_access ON app.documents
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Workflow policies - tenant-scoped access
CREATE POLICY workflow_tenant_access ON app.workflows
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Audit log policies - tenant-scoped access
CREATE POLICY audit_log_tenant_access ON app.audit_logs
  FOR ALL TO app_user
  USING (tenant_id = app.get_current_tenant());

-- Create trigger function to automatically set tenant context
CREATE OR REPLACE FUNCTION app.set_tenant_context()
RETURNS TRIGGER AS $$
BEGIN
  -- Set tenant context for new records
  IF TG_OP = 'INSERT' THEN
    IF NEW.tenant_id IS NULL THEN
      NEW.tenant_id := app.get_current_tenant();
    END IF;
    
    -- Set user context for audit records
    IF TG_TABLE_NAME = 'audit_logs' AND NEW.user_id IS NULL THEN
      NEW.user_id := app.get_current_user();
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger function for audit logging
CREATE OR REPLACE FUNCTION app.audit_log_changes()
RETURNS TRIGGER AS $$
DECLARE
  old_val JSON;
  new_val JSON;
BEGIN
  -- Convert row to JSON for comparison
  IF TG_OP = 'UPDATE' THEN
    old_val := to_jsonb(OLD) - 'created_at' - 'updated_at';
    new_val := to_jsonb(NEW) - 'created_at' - 'updated_at';
    
    -- Only log if there are actual changes
    IF old_val <> new_val THEN
      INSERT INTO app.audit_logs (
        tenant_id,
        user_id,
        action,
        entity_type,
        entity_id,
        old_values,
        new_values
      ) VALUES (
        app.get_current_tenant(),
        app.get_current_user(),
        TG_OP,
        TG_TABLE_NAME,
        COALESCE(NEW.id, OLD.id),
        old_val,
        new_val
      );
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO app.audit_logs (
      tenant_id,
      user_id,
      action,
      entity_type,
      entity_id,
      old_values
    ) VALUES (
      app.get_current_tenant(),
      app.get_current_user(),
      TG_OP,
      TG_TABLE_NAME,
      OLD.id,
      to_jsonb(OLD) - 'created_at' - 'updated_at'
    );
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO app.audit_logs (
      tenant_id,
      user_id,
      action,
      entity_type,
      entity_id,
      new_values
    ) VALUES (
      app.get_current_tenant(),
      app.get_current_user(),
      TG_OP,
      TG_TABLE_NAME,
      NEW.id,
      to_jsonb(NEW) - 'created_at' - 'updated_at'
    );
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Apply triggers to tables that need automatic tenant context
CREATE TRIGGER set_tenant_context_contacts
  BEFORE INSERT OR UPDATE ON app.contacts
  FOR EACH ROW EXECUTE FUNCTION app.set_tenant_context();

CREATE TRIGGER set_tenant_context_companies
  BEFORE INSERT OR UPDATE ON app.companies
  FOR EACH ROW EXECUTE FUNCTION app.set_tenant_context();

CREATE TRIGGER set_tenant_context_deals
  BEFORE INSERT OR UPDATE ON app.deals
  FOR EACH ROW EXECUTE FUNCTION app.set_tenant_context();

CREATE TRIGGER set_tenant_context_emails
  BEFORE INSERT OR UPDATE ON app.emails
  FOR EACH ROW EXECUTE FUNCTION app.set_tenant_context();

CREATE TRIGGER set_tenant_context_documents
  BEFORE INSERT OR UPDATE ON app.documents
  FOR EACH ROW EXECUTE FUNCTION app.set_tenant_context();

CREATE TRIGGER set_tenant_context_workflows
  BEFORE INSERT OR UPDATE ON app.workflows
  FOR EACH ROW EXECUTE FUNCTION app.set_tenant_context();

-- Apply audit triggers to all tenant tables
CREATE TRIGGER audit_contacts_changes
  AFTER INSERT OR UPDATE OR DELETE ON app.contacts
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_changes();

CREATE TRIGGER audit_companies_changes
  AFTER INSERT OR UPDATE OR DELETE ON app.companies
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_changes();

CREATE TRIGGER audit_deals_changes
  AFTER INSERT OR UPDATE OR DELETE ON app.deals
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_changes();

CREATE TRIGGER audit_emails_changes
  AFTER INSERT OR UPDATE OR DELETE ON app.emails
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_changes();

CREATE TRIGGER audit_documents_changes
  AFTER INSERT OR UPDATE OR DELETE ON app.documents
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_changes();

CREATE TRIGGER audit_workflows_changes
  AFTER INSERT OR UPDATE OR DELETE ON app.workflows
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_changes();

-- Create view for tenant-aware queries
CREATE OR REPLACE VIEW app.tenant_contacts AS
SELECT c.* 
FROM app.contacts c
WHERE c.tenant_id = app.get_current_tenant();

CREATE OR REPLACE VIEW app.tenant_companies AS
SELECT co.* 
FROM app.companies co
WHERE co.tenant_id = app.get_current_tenant();

CREATE OR REPLACE VIEW app.tenant_deals AS
SELECT d.* 
FROM app.deals d
WHERE d.tenant_id = app.get_current_tenant();

CREATE OR REPLACE VIEW app.tenant_emails AS
SELECT e.* 
FROM app.emails e
WHERE e.tenant_id = app.get_current_tenant();

CREATE OR REPLACE VIEW app.tenant_documents AS
SELECT d.* 
FROM app.documents d
WHERE d.tenant_id = app.get_current_tenant();

CREATE OR REPLACE VIEW app.tenant_workflows AS
SELECT w.* 
FROM app.workflows w
WHERE w.tenant_id = app.get_current_tenant();

-- Grant permissions on views
GRANT SELECT, INSERT, UPDATE, DELETE ON app.tenant_contacts TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.tenant_companies TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.tenant_deals TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.tenant_emails TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.tenant_documents TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.tenant_workflows TO app_user;

-- Create function to validate tenant access
CREATE OR REPLACE FUNCTION app.validate_tenant_access(target_tenant_id uuid)
RETURNS boolean AS $$
DECLARE
  current_tenant uuid;
  user_role text;
BEGIN
  current_tenant := app.get_current_tenant();
  
  -- If no tenant context, deny access
  IF current_tenant IS NULL THEN
    RETURN false;
  END IF;
  
  -- Allow access to own tenant
  IF current_tenant = target_tenant_id THEN
    RETURN true;
  END IF;
  
  -- Check if user has cross-tenant access (admin/superuser)
  SELECT tu.role INTO user_role
  FROM app.tenant_users tu
  WHERE tu.tenant_id = current_tenant 
  AND tu.user_id = app.get_current_user();
  
  RETURN user_role IN ('admin', 'owner');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to set tenant session variables
CREATE OR REPLACE FUNCTION app.set_tenant_session(tenant_id uuid, user_id uuid)
RETURNS void AS $$
BEGIN
  PERFORM set_config('app.current_tenant', tenant_id::text, false);
  PERFORM set_config('app.current_user', user_id::text, false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to clear tenant session variables
CREATE OR REPLACE FUNCTION app.clear_tenant_session()
RETURNS void AS $$
BEGIN
  PERFORM set_config('app.current_tenant', '', false);
  PERFORM set_config('app.current_user', '', false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;