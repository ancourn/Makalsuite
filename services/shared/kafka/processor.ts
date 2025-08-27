import { EachMessagePayload } from 'kafkajs';
import { KafkaEvent } from './events';
import { getKafkaService } from './service';

export interface EventHandler {
  eventType: string;
  handle(event: KafkaEvent): Promise<void>;
}

export class EventProcessor {
  private handlers: Map<string, EventHandler[]> = new Map();
  private kafkaService = getKafkaService();

  constructor() {
    this.setupDefaultHandlers();
  }

  registerHandler(handler: EventHandler): void {
    const eventType = handler.eventType;
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, []);
    }
    this.handlers.get(eventType)!.push(handler);
  }

  async processMessage(payload: EachMessagePayload): Promise<void> {
    try {
      const message = payload.message;
      const event = JSON.parse(message.value!.toString()) as KafkaEvent;

      // Validate event structure
      if (!this.validateEvent(event)) {
        console.error('Invalid event structure:', event);
        return;
      }

      // Get handlers for this event type
      const handlers = this.handlers.get(event.type);
      if (!handlers || handlers.length === 0) {
        console.log(`No handlers registered for event type: ${event.type}`);
        return;
      }

      // Execute all handlers
      await Promise.all(
        handlers.map(handler => 
          this.executeHandler(handler, event).catch(error => {
            console.error(`Handler failed for event ${event.type}:`, error);
            throw error;
          })
        )
      );

      console.log(`Event ${event.type} processed successfully for tenant ${event.tenant_id}`);
    } catch (error) {
      console.error('Error processing Kafka message:', error);
      throw error;
    }
  }

  private async executeHandler(handler: EventHandler, event: KafkaEvent): Promise<void> {
    const startTime = Date.now();
    try {
      await handler.handle(event);
      const duration = Date.now() - startTime;
      console.log(`Handler ${handler.constructor.name} processed event ${event.type} in ${duration}ms`);
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`Handler ${handler.constructor.name} failed after ${duration}ms:`, error);
      throw error;
    }
  }

  private validateEvent(event: any): event is KafkaEvent {
    return (
      event &&
      typeof event.id === 'string' &&
      typeof event.timestamp === 'string' &&
      typeof event.version === 'string' &&
      typeof event.source === 'string' &&
      typeof event.tenant_id === 'string' &&
      typeof event.type === 'string' &&
      typeof event.data === 'object'
    );
  }

  private setupDefaultHandlers(): void {
    // Add default analytics handler
    this.registerHandler({
      eventType: 'contact.created',
      handle: async (event) => {
        // Send to analytics service
        console.log(`Analytics: Contact created - ${event.data.id}`);
      },
    });

    // Add default audit log handler
    this.registerHandler({
      eventType: 'user.logged_in',
      handle: async (event) => {
        // Log user activity
        console.log(`Audit: User logged in - ${event.user_id}`);
      },
    });

    // Add default notification handler
    this.registerHandler({
      eventType: 'deal.stage_changed',
      handle: async (event) => {
        // Send notifications
        console.log(`Notification: Deal stage changed - ${event.data.deal_id}`);
      },
    });
  }

  async subscribeToTopics(topics: string[]): Promise<void> {
    await this.kafkaService.subscribe(topics, (payload) => this.processMessage(payload));
  }

  async start(): Promise<void> {
    console.log('Starting event processor...');
    
    // Subscribe to all relevant topics
    await this.subscribeToTopics([
      'crm-contacts',
      'crm-companies',
      'crm-deals',
      'mail-emails',
      'docs-documents',
      'workflow-events',
      'user-events',
      'tenant-events',
      'ai-requests',
      'ai-responses',
    ]);

    console.log('Event processor started successfully');
  }

  async stop(): Promise<void> {
    console.log('Stopping event processor...');
    await this.kafkaService.disconnect();
    console.log('Event processor stopped');
  }
}

// Example handlers for different services
export class CRMEventHandler implements EventHandler {
  eventType = 'contact.created';

  async handle(event: KafkaEvent): Promise<void> {
    // Handle CRM-specific logic
    console.log(`CRM: Processing contact creation for tenant ${event.tenant_id}`);
    
    // Update search index
    await this.updateSearchIndex(event.data);
    
    // Trigger welcome email
    await this.sendWelcomeEmail(event.data);
    
    // Update analytics
    await this.updateAnalytics(event);
  }

  private async updateSearchIndex(contact: any): Promise<void> {
    // Implementation for updating search index
    console.log(`Updating search index for contact ${contact.id}`);
  }

  private async sendWelcomeEmail(contact: any): Promise<void> {
    // Implementation for sending welcome email
    console.log(`Sending welcome email to ${contact.email}`);
  }

  private async updateAnalytics(event: KafkaEvent): Promise<void> {
    // Implementation for updating analytics
    console.log(`Updating analytics for tenant ${event.tenant_id}`);
  }
}

export class WorkflowEventHandler implements EventHandler {
  eventType = 'workflow.triggered';

  async handle(event: KafkaEvent): Promise<void> {
    console.log(`Workflow: Processing workflow trigger for tenant ${event.tenant_id}`);
    
    // Execute workflow logic
    await this.executeWorkflow(event.data.workflow_id, event.data.trigger_data);
  }

  private async executeWorkflow(workflowId: string, triggerData: any): Promise<void> {
    // Implementation for workflow execution
    console.log(`Executing workflow ${workflowId} with data:`, triggerData);
  }
}

export class AIEventHandler implements EventHandler {
  eventType = 'ai.request';

  async handle(event: KafkaEvent): Promise<void> {
    console.log(`AI: Processing AI request for tenant ${event.tenant_id}`);
    
    try {
      // Process AI request
      const response = await this.processAIRequest(event.data);
      
      // Publish response
      const { AIResponseEvent } = await import('./events');
      const responseEvent = new AIResponseEvent(event.tenant_id, response, event.id);
      await getKafkaService().publish('ai-responses', responseEvent);
    } catch (error) {
      console.error('AI processing failed:', error);
      
      // Publish error event
      const { WorkflowFailedEvent } = await import('./events');
      const errorEvent = new WorkflowFailedEvent(event.tenant_id, event.data.workflow_id, error.message);
      await getKafkaService().publish('workflow-events', errorEvent);
    }
  }

  private async processAIRequest(request: any): Promise<any> {
    // Implementation for AI processing
    console.log('Processing AI request:', request);
    
    // Simulate AI processing
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return {
      request_id: request.id,
      response: 'AI processing completed',
      confidence: 0.95,
      processed_at: new Date().toISOString(),
    };
  }
}

// Singleton instance
let eventProcessor: EventProcessor | null = null;

export function getEventProcessor(): EventProcessor {
  if (!eventProcessor) {
    eventProcessor = new EventProcessor();
    
    // Register default handlers
    eventProcessor.registerHandler(new CRMEventHandler());
    eventProcessor.registerHandler(new WorkflowEventHandler());
    eventProcessor.registerHandler(new AIEventHandler());
  }

  return eventProcessor;
}