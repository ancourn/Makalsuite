# Kaldrix Suite

Enterprise Business Platform - CRM, Mail, Docs, Chat & Workflow Automation

## Architecture

```
/kaldrix-suite/
├─ /apps/
│  ├─ /web/ → Next.js frontend (dashboard, mail UI, docs viewer)
│  ├─ /mobile/ → React Native / Flutter app (optional)
│  └─ /admin/ → Admin console
├─ /services/
│  ├─ /auth/ → NestJS Auth service (SSO, JWT, SCIM)
│  ├─ /crm/ → CRM service (contacts, pipelines)
│  ├─ /mail/ → Mail service (IMAP/SMTP + webmail API)
│  ├─ /docs/ → Docs service (file metadata + OnlyOffice/Collabora sync)
│  ├─ /chat/ → Chat service (channels, presence, notifications)
│  ├─ /workflow/ → Workflow automation (n8n/custom)
│  ├─ /connectors/ → 3rd-party adapters (Slack, SAP, Gmail, etc.)
│  └─ /worker/ → Background jobs (queues, ETL, AI tasks)
├─ /infra/
│  ├─ docker-compose.yml
│  ├─ /k8s/ → Helm charts + k8s manifests
│  ├─ /terraform/ → IaC starter for cloud infra
│  └─ /scripts/
├─ /libs/ → Shared packages (db models, utils, auth-client SDKs)
└─ .github/ → CI/CD workflows
```

## Quick Start

### Infrastructure
```bash
# Start all infrastructure services
npm run dev:infra
```

### Development
```bash
# Install dependencies
npm install

# Start web frontend
npm run dev:web

# Start auth service
npm run dev:auth
```

### Services
- **Web App**: http://localhost:3000
- **Auth Service**: http://localhost:3001
- **Keycloak**: http://localhost:8080
- **MailHog**: http://localhost:8025

## Technology Stack

### Core Infrastructure
- **Database**: PostgreSQL with Row-Level Security
- **Object Storage**: MinIO (S3-compatible)
- **Message Queue**: Apache Kafka
- **Identity**: Keycloak (SSO/MFA)
- **Mail**: MailHog (development SMTP)

### Backend Services
- **Framework**: NestJS with TypeScript
- **Authentication**: JWT + OAuth2
- **Multi-tenancy**: Row-Level Security
- **API**: RESTful with OpenAPI documentation

### Frontend
- **Framework**: Next.js 15 with App Router
- **UI**: shadcn/ui + Tailwind CSS
- **State**: Zustand + TanStack Query
- **Auth**: NextAuth.js

## Development Environment

### Prerequisites
- Node.js 18+
- Docker & Docker Compose
- PostgreSQL client tools

### Setup
1. Clone the repository
2. Run `npm install`
3. Start infrastructure: `npm run dev:infra`
4. Start individual services as needed

### Database Management
```bash
# Generate Prisma client
cd apps/web && npm run db:generate

# Push schema changes
cd apps/web && npm run db:push

# Reset database
cd apps/web && npm run db:reset
```

## API Documentation

API documentation is available via OpenAPI specification in `/docs/openapi.yaml`.

## Security

- Multi-tenant data isolation with RLS
- JWT-based authentication
- OAuth2 integration with Keycloak
- Rate limiting and request validation
- Security headers and CORS configuration

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

MIT License - see LICENSE file for details.