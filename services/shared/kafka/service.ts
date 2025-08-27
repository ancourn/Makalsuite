import { Kafka, Producer, Consumer, EachMessagePayload } from 'kafkajs';
import { KafkaEvent, KAFKA_TOPICS } from './events';

export class KafkaService {
  private kafka: Kafka;
  private producer: Producer;
  private consumer: Consumer;
  private isConnected = false;

  constructor(
    private brokers: string[],
    private clientId: string,
    private groupId?: string
  ) {
    this.kafka = new Kafka({
      clientId: this.clientId,
      brokers: this.brokers,
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: true,
      maxInFlightRequests: 1,
      idempotent: true,
      transactionTimeout: 30000,
    });

    this.consumer = this.kafka.consumer({
      groupId: this.groupId || `${this.clientId}-group`,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
      maxBytesPerPartition: 1048576, // 1MB
      minBytes: 1,
      maxBytes: 10485760, // 10MB
      maxWaitTimeInMs: 100,
    });
  }

  async connect(): Promise<void> {
    if (this.isConnected) return;

    try {
      await this.producer.connect();
      if (this.groupId) {
        await this.consumer.connect();
      }
      this.isConnected = true;
      console.log('Kafka service connected successfully');
    } catch (error) {
      console.error('Failed to connect to Kafka:', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.isConnected) return;

    try {
      await this.producer.disconnect();
      if (this.groupId) {
        await this.consumer.disconnect();
      }
      this.isConnected = false;
      console.log('Kafka service disconnected successfully');
    } catch (error) {
      console.error('Failed to disconnect from Kafka:', error);
      throw error;
    }
  }

  async publish(topic: string, event: KafkaEvent): Promise<void> {
    if (!this.isConnected) {
      await this.connect();
    }

    try {
      const message = {
        key: event.tenant_id, // Partition by tenant_id for data locality
        value: event.toJSON(),
        headers: {
          'event-type': event.type,
          'event-version': event.version,
          'tenant-id': event.tenant_id,
          'user-id': event.user_id || '',
          'timestamp': event.timestamp.toISOString(),
        },
      };

      await this.producer.send({
        topic,
        messages: [message],
      });

      console.log(`Event published to topic ${topic}: ${event.type}`);
    } catch (error) {
      console.error(`Failed to publish event to topic ${topic}:`, error);
      throw error;
    }
  }

  async subscribe(topics: string[], callback: (message: EachMessagePayload) => Promise<void>): Promise<void> {
    if (!this.isConnected) {
      await this.connect();
    }

    try {
      await this.consumer.subscribe({ topics, fromBeginning: false });

      await this.consumer.run({
        eachMessage: async (payload) => {
          try {
            await callback(payload);
          } catch (error) {
            console.error('Error processing message:', error);
            // Send to dead letter queue
            await this.sendToDeadLetterQueue(payload, error);
          }
        },
      });

      console.log(`Subscribed to topics: ${topics.join(', ')}`);
    } catch (error) {
      console.error('Failed to subscribe to topics:', error);
      throw error;
    }
  }

  async createTopics(topics: Array<{ topic: string; numPartitions?: number; replicationFactor?: number }>): Promise<void> {
    if (!this.isConnected) {
      await this.connect();
    }

    try {
      const admin = this.kafka.admin();
      await admin.connect();

      const topicExists = await admin.listTopics();
      const topicsToCreate = topics.filter(t => !topicExists.includes(t.topic));

      if (topicsToCreate.length > 0) {
        await admin.createTopics({
          topics: topicsToCreate.map(t => ({
            topic: t.topic,
            numPartitions: t.numPartitions || 3,
            replicationFactor: t.replicationFactor || 1,
          })),
        });

        console.log(`Created topics: ${topicsToCreate.map(t => t.topic).join(', ')}`);
      }

      await admin.disconnect();
    } catch (error) {
      console.error('Failed to create topics:', error);
      throw error;
    }
  }

  private async sendToDeadLetterQueue(payload: EachMessagePayload, error: Error): Promise<void> {
    try {
      const deadLetterMessage = {
        key: payload.message.key?.toString(),
        value: payload.message.value?.toString(),
        headers: {
          ...payload.message.headers,
          'original-topic': payload.topic,
          'error-message': error.message,
          'error-stack': error.stack,
          'processed-at': new Date().toISOString(),
        },
      };

      await this.producer.send({
        topic: KAFKA_TOPICS.DEAD_LETTER_QUEUE,
        messages: [deadLetterMessage],
      });

      console.log('Message sent to dead letter queue');
    } catch (dlqError) {
      console.error('Failed to send message to dead letter queue:', dlqError);
    }
  }

  // Helper methods for common event publishing
  async publishContactCreated(tenantId: string, contact: any, userId?: string): Promise<void> {
    const { ContactCreatedEvent } = await import('./events');
    const event = new ContactCreatedEvent(tenantId, contact, userId);
    await this.publish(KAFKA_TOPICS.CRM_CONTACTS, event);
  }

  async publishDealCreated(tenantId: string, deal: any, userId?: string): Promise<void> {
    const { DealCreatedEvent } = await import('./events');
    const event = new DealCreatedEvent(tenantId, deal, userId);
    await this.publish(KAFKA_TOPICS.CRM_DEALS, event);
  }

  async publishEmailReceived(tenantId: string, email: any): Promise<void> {
    const { EmailReceivedEvent } = await import('./events');
    const event = new EmailReceivedEvent(tenantId, email);
    await this.publish(KAFKA_TOPICS.MAIL_EMAILS, event);
  }

  async publishDocumentUploaded(tenantId: string, document: any, userId?: string): Promise<void> {
    const { DocumentUploadedEvent } = await import('./events');
    const event = new DocumentUploadedEvent(tenantId, document, userId);
    await this.publish(KAFKA_TOPICS.DOCS_DOCUMENTS, event);
  }

  async publishWorkflowTriggered(tenantId: string, workflowId: string, triggerData: any): Promise<void> {
    const { WorkflowTriggeredEvent } = await import('./events');
    const event = new WorkflowTriggeredEvent(tenantId, workflowId, triggerData);
    await this.publish(KAFKA_TOPICS.WORKFLOW_EVENTS, event);
  }

  async publishUserLoggedIn(tenantId: string, userId: string, metadata?: Record<string, any>): Promise<void> {
    const { UserLoggedInEvent } = await import('./events');
    const event = new UserLoggedInEvent(tenantId, userId, metadata);
    await this.publish(KAFKA_TOPICS.USER_EVENTS, event);
  }

  async publishAIRequest(tenantId: string, request: any, userId?: string): Promise<void> {
    const { AIRequestEvent } = await import('./events');
    const event = new AIRequestEvent(tenantId, request, userId);
    await this.publish(KAFKA_TOPICS.AI_REQUESTS, event);
  }

  // Transaction support
  async createTransaction(): Promise<any> {
    if (!this.isConnected) {
      await this.connect();
    }

    return this.producer.transaction();
  }
}

// Singleton instance
let kafkaService: KafkaService | null = null;

export function getKafkaService(): KafkaService {
  if (!kafkaService) {
    const brokers = process.env.KAFKA_BROKERS?.split(',') || ['localhost:9092'];
    const clientId = process.env.KAFKA_CLIENT_ID || 'kaldrix-service';
    const groupId = process.env.KAFKA_GROUP_ID;

    kafkaService = new KafkaService(brokers, clientId, groupId);
  }

  return kafkaService;
}

// Initialize Kafka service with default topics
export async function initializeKafkaService(): Promise<KafkaService> {
  const service = getKafkaService();
  
  // Create default topics
  await service.createTopics([
    { topic: KAFKA_TOPICS.CRM_CONTACTS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.CRM_COMPANIES, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.CRM_DEALS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.MAIL_EMAILS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.DOCS_DOCUMENTS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.WORKFLOW_EVENTS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.USER_EVENTS, numPartitions: 3, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.TENANT_EVENTS, numPartitions: 3, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.AI_REQUESTS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.AI_RESPONSES, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.ANALYTICS_EVENTS, numPartitions: 6, replicationFactor: 1 },
    { topic: KAFKA_TOPICS.DEAD_LETTER_QUEUE, numPartitions: 3, replicationFactor: 1 },
  ]);

  return service;
}