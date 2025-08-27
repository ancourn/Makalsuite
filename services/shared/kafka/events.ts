// Kafka event definitions for Kaldrix Suite
export interface KafkaEvent {
  id: string;
  timestamp: Date;
  version: string;
  source: string;
  tenant_id: string;
  user_id?: string;
  type: string;
  data: any;
  metadata?: Record<string, any>;
}

// Base event class
export abstract class BaseEvent implements KafkaEvent {
  public readonly id: string;
  public readonly timestamp: Date;
  public readonly version: string;
  public readonly source: string;
  public readonly tenant_id: string;
  public readonly user_id?: string;
  public readonly type: string;
  public readonly data: any;
  public readonly metadata?: Record<string, any>;

  constructor(
    type: string,
    tenant_id: string,
    data: any,
    options: {
      user_id?: string;
      metadata?: Record<string, any>;
      source?: string;
    } = {}
  ) {
    this.id = require('uuid').v4();
    this.timestamp = new Date();
    this.version = '1.0.0';
    this.source = options.source || 'kaldrix-suite';
    this.tenant_id = tenant_id;
    this.user_id = options.user_id;
    this.type = type;
    this.data = data;
    this.metadata = options.metadata;
  }

  toJSON(): string {
    return JSON.stringify({
      id: this.id,
      timestamp: this.timestamp.toISOString(),
      version: this.version,
      source: this.source,
      tenant_id: this.tenant_id,
      user_id: this.user_id,
      type: this.type,
      data: this.data,
      metadata: this.metadata,
    });
  }
}

// CRM Events
export class ContactCreatedEvent extends BaseEvent {
  constructor(tenant_id: string, contact: any, user_id?: string) {
    super('contact.created', tenant_id, contact, { user_id });
  }
}

export class ContactUpdatedEvent extends BaseEvent {
  constructor(tenant_id: string, contact: any, user_id?: string) {
    super('contact.updated', tenant_id, contact, { user_id });
  }
}

export class ContactDeletedEvent extends BaseEvent {
  constructor(tenant_id: string, contact_id: string, user_id?: string) {
    super('contact.deleted', tenant_id, { contact_id }, { user_id });
  }
}

export class CompanyCreatedEvent extends BaseEvent {
  constructor(tenant_id: string, company: any, user_id?: string) {
    super('company.created', tenant_id, company, { user_id });
  }
}

export class DealCreatedEvent extends BaseEvent {
  constructor(tenant_id: string, deal: any, user_id?: string) {
    super('deal.created', tenant_id, deal, { user_id });
  }
}

export class DealStageChangedEvent extends BaseEvent {
  constructor(tenant_id: string, deal_id: string, old_stage: string, new_stage: string, user_id?: string) {
    super('deal.stage_changed', tenant_id, { deal_id, old_stage, new_stage }, { user_id });
  }
}

// Mail Events
export class EmailReceivedEvent extends BaseEvent {
  constructor(tenant_id: string, email: any) {
    super('email.received', tenant_id, email);
  }
}

export class EmailSentEvent extends BaseEvent {
  constructor(tenant_id: string, email: any, user_id?: string) {
    super('email.sent', tenant_id, email, { user_id });
  }
}

export class EmailOpenedEvent extends BaseEvent {
  constructor(tenant_id: string, email_id: string, opened_at: Date) {
    super('email.opened', tenant_id, { email_id, opened_at });
  }
}

// Document Events
export class DocumentUploadedEvent extends BaseEvent {
  constructor(tenant_id: string, document: any, user_id?: string) {
    super('document.uploaded', tenant_id, document, { user_id });
  }
}

export class DocumentUpdatedEvent extends BaseEvent {
  constructor(tenant_id: string, document: any, user_id?: string) {
    super('document.updated', tenant_id, document, { user_id });
  }
}

// Workflow Events
export class WorkflowTriggeredEvent extends BaseEvent {
  constructor(tenant_id: string, workflow_id: string, trigger_data: any) {
    super('workflow.triggered', tenant_id, { workflow_id, trigger_data });
  }
}

export class WorkflowExecutedEvent extends BaseEvent {
  constructor(tenant_id: string, workflow_id: string, execution_result: any) {
    super('workflow.executed', tenant_id, { workflow_id, execution_result });
  }
}

export class WorkflowFailedEvent extends BaseEvent {
  constructor(tenant_id: string, workflow_id: string, error: string) {
    super('workflow.failed', tenant_id, { workflow_id, error });
  }
}

// User Events
export class UserLoggedInEvent extends BaseEvent {
  constructor(tenant_id: string, user_id: string, metadata?: Record<string, any>) {
    super('user.logged_in', tenant_id, { user_id }, { metadata });
  }
}

export class UserRegisteredEvent extends BaseEvent {
  constructor(tenant_id: string, user: any) {
    super('user.registered', tenant_id, user);
  }
}

// System Events
export class TenantCreatedEvent extends BaseEvent {
  constructor(tenant_id: string, tenant: any) {
    super('tenant.created', tenant_id, tenant);
  }
}

export class TenantUpdatedEvent extends BaseEvent {
  constructor(tenant_id: string, tenant: any) {
    super('tenant.updated', tenant_id, tenant);
  }
}

// AI/ML Events
export class AIRequestEvent extends BaseEvent {
  constructor(tenant_id: string, request: any, user_id?: string) {
    super('ai.request', tenant_id, request, { user_id });
  }
}

export class AIResponseEvent extends BaseEvent {
  constructor(tenant_id: string, response: any, request_id: string) {
    super('ai.response', tenant_id, { response, request_id });
  }
}

// Kafka Topics Configuration
export const KAFKA_TOPICS = {
  // CRM Topics
  CRM_CONTACTS: 'crm-contacts',
  CRM_COMPANIES: 'crm-companies',
  CRM_DEALS: 'crm-deals',
  
  // Mail Topics
  MAIL_EMAILS: 'mail-emails',
  MAIL_EVENTS: 'mail-events',
  
  // Document Topics
  DOCS_DOCUMENTS: 'docs-documents',
  DOCS_EVENTS: 'docs-events',
  
  // Workflow Topics
  WORKFLOW_EVENTS: 'workflow-events',
  WORKFLOW_EXECUTIONS: 'workflow-executions',
  
  // User Topics
  USER_EVENTS: 'user-events',
  USER_SESSIONS: 'user-sessions',
  
  // System Topics
  SYSTEM_EVENTS: 'system-events',
  TENANT_EVENTS: 'tenant-events',
  
  // AI/ML Topics
  AI_REQUESTS: 'ai-requests',
  AI_RESPONSES: 'ai-responses',
  
  // Analytics Topics
  ANALYTICS_EVENTS: 'analytics-events',
  ANALYTICS_METRICS: 'analytics-metrics',
  
  // Dead Letter Queue
  DEAD_LETTER_QUEUE: 'dead-letter-queue',
} as const;

// Event Schema Registry
export const EVENT_SCHEMAS = {
  'contact.created': {
    type: 'object',
    properties: {
      id: { type: 'string' },
      tenant_id: { type: 'string' },
      first_name: { type: 'string' },
      last_name: { type: 'string' },
      email: { type: 'string', format: 'email' },
      phone: { type: 'string' },
      company: { type: 'string' },
      status: { type: 'string', enum: ['active', 'inactive', 'lead', 'customer', 'partner'] },
      created_at: { type: 'string', format: 'date-time' },
    },
    required: ['id', 'tenant_id', 'first_name', 'last_name'],
  },
  
  'deal.created': {
    type: 'object',
    properties: {
      id: { type: 'string' },
      tenant_id: { type: 'string' },
      name: { type: 'string' },
      value: { type: 'number' },
      currency: { type: 'string' },
      stage: { type: 'string' },
      contact_id: { type: 'string' },
      company_id: { type: 'string' },
      created_at: { type: 'string', format: 'date-time' },
    },
    required: ['id', 'tenant_id', 'name', 'stage'],
  },
  
  'email.received': {
    type: 'object',
    properties: {
      id: { type: 'string' },
      tenant_id: { type: 'string' },
      message_id: { type: 'string' },
      subject: { type: 'string' },
      from_address: { type: 'string', format: 'email' },
      to_addresses: { type: 'array', items: { type: 'string', format: 'email' } },
      received_at: { type: 'string', format: 'date-time' },
    },
    required: ['id', 'tenant_id', 'message_id', 'subject', 'from_address', 'to_addresses'],
  },
  
  'document.uploaded': {
    type: 'object',
    properties: {
      id: { type: 'string' },
      tenant_id: { type: 'string' },
      name: { type: 'string' },
      type: { type: 'string' },
      size: { type: 'integer' },
      uploaded_by: { type: 'string' },
      uploaded_at: { type: 'string', format: 'date-time' },
    },
    required: ['id', 'tenant_id', 'name', 'type', 'size'],
  },
};