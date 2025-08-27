import { getAIOrchestrator } from './orchestrator';
import { getVectorSearchService } from './vector-search';
import { KafkaEvent } from '../kafka/events';
import { getKafkaService } from '../kafka/service';

export interface AIProcessingRequest {
  tenant_id: string;
  user_id?: string;
  type: 'chat' | 'image_generation' | 'web_search' | 'document_analysis' | 'business_insights' | 'email_generation';
  data: any;
  options?: any;
}

export interface AIProcessingResponse {
  request_id: string;
  tenant_id: string;
  type: string;
  result: any;
  processing_time: number;
  tokens_used?: number;
  cost?: number;
}

export class AIProcessingService {
  private aiOrchestrator = getAIOrchestrator();
  private vectorSearch = getVectorSearchService();
  private kafkaService = getKafkaService();

  constructor() {
    this.initializeService();
  }

  private async initializeService(): Promise<void> {
    console.log('Initializing AI Processing Service...');
    
    // Subscribe to AI request events
    await this.kafkaService.subscribe(['ai-requests'], async (payload) => {
      await this.handleAIRequest(payload);
    });
  }

  async processRequest(request: AIProcessingRequest): Promise<AIProcessingResponse> {
    const startTime = Date.now();
    const requestId = `ai-req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    try {
      let result: any;
      let tokensUsed = 0;

      switch (request.type) {
        case 'chat':
          result = await this.handleChatRequest(request);
          break;
        case 'image_generation':
          result = await this.handleImageGenerationRequest(request);
          break;
        case 'web_search':
          result = await this.handleWebSearchRequest(request);
          break;
        case 'document_analysis':
          result = await this.handleDocumentAnalysisRequest(request);
          break;
        case 'business_insights':
          result = await this.handleBusinessInsightsRequest(request);
          break;
        case 'email_generation':
          result = await this.handleEmailGenerationRequest(request);
          break;
        default:
          throw new Error(`Unknown AI request type: ${request.type}`);
      }

      const processingTime = Date.now() - startTime;
      const response: AIProcessingResponse = {
        request_id: requestId,
        tenant_id: request.tenant_id,
        type: request.type,
        result,
        processing_time,
        tokens_used: tokensUsed,
      };

      // Publish response event
      await this.publishAIResponse(request, response);

      return response;
    } catch (error) {
      console.error(`AI processing failed for request ${requestId}:`, error);
      
      const errorResponse: AIProcessingResponse = {
        request_id: requestId,
        tenant_id: request.tenant_id,
        type: request.type,
        result: { error: error.message },
        processing_time: Date.now() - startTime,
      };

      await this.publishAIResponse(request, errorResponse);
      throw error;
    }
  }

  private async handleChatRequest(request: AIProcessingRequest): Promise<any> {
    const { messages, ...options } = request.data;
    
    // Add tenant context to system message
    const systemMessage = {
      role: 'system' as const,
      content: `You are an AI assistant for tenant ${request.tenant_id}. Provide helpful, accurate, and context-aware responses.`,
    };

    const response = await this.aiOrchestrator.chat({
      messages: [systemMessage, ...messages],
      ...options,
    });

    return {
      content: response.choices[0].message.content,
      usage: response.usage,
      model: response.model,
    };
  }

  private async handleImageGenerationRequest(request: AIProcessingRequest): Promise<any> {
    const { prompt, ...options } = request.data;
    
    const response = await this.aiOrchestrator.generateImages({
      prompt,
      ...options,
    });

    return {
      images: response.data,
      revised_prompt: response.data[0]?.revised_prompt || prompt,
    };
  }

  private async handleWebSearchRequest(request: AIProcessingRequest): Promise<any> {
    const { query, ...options } = request.data;
    
    const response = await this.aiOrchestrator.webSearch(query, options);
    
    return {
      query,
      results: response.results,
      total_results: response.results.length,
    };
  }

  private async handleDocumentAnalysisRequest(request: AIProcessingRequest): Promise<any> {
    const { document } = request.data;
    
    // First, add document to vector search for future retrieval
    await this.vectorSearch.addDocument({
      tenant_id: request.tenant_id,
      content: document.content,
      metadata: {
        name: document.name,
        type: document.type,
        uploaded_by: request.user_id,
        ...document.metadata,
      },
    });

    // Analyze document content
    const analysis = await this.aiOrchestrator.analyzeDocumentContent(
      request.tenant_id,
      document
    );

    return {
      document_id: document.id,
      analysis,
      indexed: true,
    };
  }

  private async handleBusinessInsightsRequest(request: AIProcessingRequest): Promise<any> {
    const { data_type, data, time_period } = request.data;
    
    const insights = await this.aiOrchestrator.generateBusinessInsights(
      request.tenant_id,
      data_type,
      data
    );

    return {
      data_type,
      time_period,
      insights,
      generated_at: new Date().toISOString(),
    };
  }

  private async handleEmailGenerationRequest(request: AIProcessingRequest): Promise<any> {
    const { purpose, recipient, context } = request.data;
    
    const emailContent = await this.aiOrchestrator.generateEmailContent(
      request.tenant_id,
      purpose,
      recipient,
      context
    );

    // Parse email content to extract subject and body
    const lines = emailContent.split('\n');
    const subjectLine = lines.find(line => line.toLowerCase().includes('subject:'));
    const subject = subjectLine ? subjectLine.replace(/subject:\s*/i, '').trim() : purpose;
    
    const bodyStart = lines.findIndex(line => 
      line.toLowerCase().includes('dear') || 
      line.toLowerCase().includes('hello') ||
      line.toLowerCase().includes('hi')
    );
    
    const body = bodyStart !== -1 
      ? lines.slice(bodyStart).join('\n')
      : emailContent;

    return {
      subject,
      body,
      purpose,
      recipient,
      generated_at: new Date().toISOString(),
    };
  }

  private async handleAIRequest(payload: any): Promise<void> {
    try {
      const message = payload.message;
      const request: AIProcessingRequest = JSON.parse(message.value!.toString());

      console.log(`Processing AI request: ${request.type} for tenant ${request.tenant_id}`);

      const response = await this.processRequest(request);
      console.log(`AI request completed: ${response.request_id}`);
    } catch (error) {
      console.error('Failed to handle AI request:', error);
    }
  }

  private async publishAIResponse(request: AIProcessingRequest, response: AIProcessingResponse): Promise<void> {
    const { AIResponseEvent } = await import('../kafka/events');
    const event = new AIResponseEvent(request.tenant_id, response, response.request_id);
    
    await this.kafkaService.publish('ai-responses', event);
  }

  // Advanced AI features
  async processDocumentWithRAG(
    tenantId: string,
    document: { content: string; metadata: any },
    query: string
  ): Promise<any> {
    // Add document to vector search
    const docId = await this.vectorSearch.addDocument({
      tenant_id: tenantId,
      content: document.content,
      metadata: document.metadata,
    });

    // Perform semantic search to find relevant context
    const searchResults = await this.vectorSearch.semanticSearch(
      query,
      tenantId,
      { limit: 5, includeMetadata: true }
    );

    // Build context from search results
    const context = searchResults
      .map(result => result.content)
      .join('\n\n');

    // Generate response using RAG
    const response = await this.aiOrchestrator.chat({
      messages: [
        {
          role: 'system',
          content: `You are an AI assistant with access to the following context. Use this information to provide accurate and helpful responses.\n\nContext:\n${context}`,
        },
        {
          role: 'user',
          content: query,
        },
      ],
      temperature: 0.3,
      maxTokens: 1000,
    });

    return {
      query,
      context_used: context.substring(0, 500) + '...',
      response: response.choices[0].message.content,
      sources: searchResults.map(result => ({
        id: result.id,
        score: result.score,
        metadata: result.metadata,
      })),
      document_id: docId,
    };
  }

  async generateWorkflowAutomationSuggestions(
    tenantId: string,
    businessProcesses: any[]
  ): Promise<any> {
    const suggestions = await this.aiOrchestrator.generateWorkflowSuggestions(
      tenantId,
      businessProcesses,
      ['efficiency', 'cost_reduction', 'customer_satisfaction']
    );

    return {
      tenant_id: tenantId,
      suggestions,
      generated_at: new Date().toISOString(),
      implementation_priority: suggestions.suggestions?.map((s: any) => ({
        name: s.name,
        priority: s.priority || 'medium',
        estimated_roi: s.estimated_roi || 'unknown',
        complexity: s.complexity || 'medium',
      })) || [],
    };
  }

  async performSentimentAnalysis(
    tenantId: string,
    texts: string[]
  ): Promise<any> {
    const prompt = `
      Analyze the sentiment of the following texts for tenant ${tenantId}:
      
      Texts:
      ${texts.map((text, index) => `${index + 1}. ${text}`).join('\n')}
      
      For each text, provide:
      1. Overall sentiment (positive, negative, neutral)
      2. Confidence score (0-1)
      3. Key emotional indicators
      4. Suggested actions
      
      Format your response as JSON.
    `;

    const response = await this.aiOrchestrator.chat({
      messages: [
        {
          role: 'system',
          content: 'You are a sentiment analysis expert providing detailed emotional insights.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.2,
      maxTokens: 2000,
    });

    try {
      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      return {
        analysis: response.choices[0].message.content,
        error: 'Failed to parse JSON response',
      };
    }
  }

  // Monitoring and analytics
  async getProcessingStatistics(): Promise<any> {
    const vectorStats = this.vectorSearch.getStatistics();
    
    return {
      vector_search: vectorStats,
      ai_requests: {
        total_processed: 0, // Track this in your database
        average_processing_time: 0,
        success_rate: 0,
      },
      tenant_usage: {}, // Track per-tenant usage
    };
  }
}

// Singleton instance
let aiProcessingService: AIProcessingService | null = null;

export function getAIProcessingService(): AIProcessingService {
  if (!aiProcessingService) {
    aiProcessingService = new AIProcessingService();
  }
  return aiProcessingService;
}