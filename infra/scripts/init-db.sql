-- Initialize Keycloak database
CREATE DATABASE keycloak;
CREATE USER keycloak WITH PASSWORD 'keycloak123';
GRANT ALL PRIVILEGES ON DATABASE keycloak TO keycloak;

-- Create application database extensions
\c kaldrix;

-- Enable useful extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Create application user for services
CREATE USER app_user WITH PASSWORD 'app_password123';

-- Grant necessary permissions
GRANT CONNECT ON DATABASE kaldrix TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT CREATE ON SCHEMA public TO app_user;

-- Set default permissions for future objects
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO app_user;

-- Create application schema
CREATE SCHEMA IF NOT EXISTS app;
GRANT ALL ON SCHEMA app TO app_user;

-- Set search path
ALTER ROLE app_user SET search_path TO app, public;

-- Create initial tenant
INSERT INTO app.tenants (id, name, domain, created_at, updated_at) 
VALUES (
  uuid_generate_v4(),
  'Default Tenant',
  'localhost',
  NOW(),
  NOW()
) ON CONFLICT (id) DO NOTHING;

-- Create initial admin user
INSERT INTO app.users (id, email, password_hash, first_name, last_name, is_active, email_verified, created_at, updated_at) 
VALUES (
  uuid_generate_v4(),
  'admin@kaldrix.com',
  crypt('admin123', gen_salt('bf')),
  'Admin',
  'User',
  true,
  true,
  NOW(),
  NOW()
) ON CONFLICT (email) DO NOTHING;

-- Create tenant user association
INSERT INTO app.tenant_users (tenant_id, user_id, role, created_at, updated_at)
SELECT t.id, u.id, 'admin', NOW(), NOW()
FROM app.tenants t, app.users u
WHERE t.name = 'Default Tenant' AND u.email = 'admin@kaldrix.com'
ON CONFLICT (tenant_id, user_id) DO NOTHING;