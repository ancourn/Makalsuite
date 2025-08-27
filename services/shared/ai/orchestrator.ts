import ZAI from 'z-ai-web-dev-sdk';

export interface AIProvider {
  name: string;
  chatCompletions(request: ChatCompletionRequest): Promise<ChatCompletionResponse>;
  generateImages(request: ImageGenerationRequest): Promise<ImageGenerationResponse>;
  webSearch(query: string, options?: WebSearchOptions): Promise<WebSearchResponse>;
}

export interface ChatCompletionRequest {
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
}

export interface ChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finishReason: string;
  }>;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface ImageGenerationRequest {
  prompt: string;
  model?: string;
  size?: string;
  quality?: string;
  n?: number;
}

export interface ImageGenerationResponse {
  created: number;
  data: Array<{
    url?: string;
    b64_json?: string;
    revised_prompt?: string;
  }>;
}

export interface WebSearchOptions {
  num?: number;
  timeout?: number;
  language?: string;
  region?: string;
}

export interface WebSearchResponse {
  results: Array<{
    url: string;
    name: string;
    snippet: string;
    hostName: string;
    rank: number;
    date: string;
    favicon: string;
  }>;
}

// Z-AI Provider Implementation
export class ZAIProvider implements AIProvider {
  private zai: ZAI;
  private isConnected = false;

  constructor() {
    this.zai = new ZAI();
  }

  async connect(): Promise<void> {
    if (this.isConnected) return;

    try {
      await this.zai.create();
      this.isConnected = true;
      console.log('Z-AI provider connected successfully');
    } catch (error) {
      console.error('Failed to connect to Z-AI provider:', error);
      throw error;
    }
  }

  async chatCompletions(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    if (!this.isConnected) {
      await this.connect();
    }

    try {
      const completion = await this.zai.chat.completions.create({
        messages: request.messages,
        model: request.model || 'gpt-3.5-turbo',
        temperature: request.temperature || 0.7,
        max_tokens: request.maxTokens || 1000,
        top_p: request.topP || 1,
        frequency_penalty: request.frequencyPenalty || 0,
        presence_penalty: request.presencePenalty || 0,
      });

      return {
        id: completion.id || `chat-${Date.now()}`,
        object: 'chat.completion',
        created: Date.now(),
        model: completion.model || 'gpt-3.5-turbo',
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: completion.choices[0]?.message?.content || '',
            },
            finishReason: 'stop',
          },
        ],
        usage: {
          promptTokens: completion.usage?.prompt_tokens || 0,
          completionTokens: completion.usage?.completion_tokens || 0,
          totalTokens: completion.usage?.total_tokens || 0,
        },
      };
    } catch (error) {
      console.error('Z-AI chat completion failed:', error);
      throw error;
    }
  }

  async generateImages(request: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    if (!this.isConnected) {
      await this.connect();
    }

    try {
      const response = await this.zai.images.generations.create({
        prompt: request.prompt,
        size: request.size || '1024x1024',
        n: request.n || 1,
      });

      return {
        created: Date.now(),
        data: response.data.map(item => ({
          b64_json: item.base64,
          revised_prompt: request.prompt,
        })),
      };
    } catch (error) {
      console.error('Z-AI image generation failed:', error);
      throw error;
    }
  }

  async webSearch(query: string, options: WebSearchOptions = {}): Promise<WebSearchResponse> {
    if (!this.isConnected) {
      await this.connect();
    }

    try {
      const searchResult = await this.zai.functions.invoke('web_search', {
        query,
        num: options.num || 10,
      });

      return {
        results: searchResult,
      };
    } catch (error) {
      console.error('Z-AI web search failed:', error);
      throw error;
    }
  }
}

// AI Orchestrator
export class AIOrchestrator {
  private providers: Map<string, AIProvider> = new Map();
  private defaultProvider: string = 'zai';

  constructor() {
    this.initializeProviders();
  }

  private initializeProviders(): void {
    // Register Z-AI provider
    this.registerProvider('zai', new ZAIProvider());
  }

  registerProvider(name: string, provider: AIProvider): void {
    this.providers.set(name, provider);
  }

  setDefaultProvider(name: string): void {
    if (!this.providers.has(name)) {
      throw new Error(`Provider ${name} not found`);
    }
    this.defaultProvider = name;
  }

  getProvider(name?: string): AIProvider {
    const providerName = name || this.defaultProvider;
    const provider = this.providers.get(providerName);
    
    if (!provider) {
      throw new Error(`Provider ${providerName} not found`);
    }

    return provider;
  }

  async chat(request: ChatCompletionRequest, provider?: string): Promise<ChatCompletionResponse> {
    const aiProvider = this.getProvider(provider);
    return aiProvider.chatCompletions(request);
  }

  async generateImages(request: ImageGenerationRequest, provider?: string): Promise<ImageGenerationResponse> {
    const aiProvider = this.getProvider(provider);
    return aiProvider.generateImages(request);
  }

  async webSearch(query: string, options?: WebSearchOptions, provider?: string): Promise<WebSearchResponse> {
    const aiProvider = this.getProvider(provider);
    return aiProvider.webSearch(query, options);
  }

  // Specialized AI functions for business use cases
  async generateBusinessInsights(tenantId: string, dataType: string, data: any): Promise<string> {
    const prompt = `
      As a business intelligence expert, analyze the following ${dataType} data for tenant ${tenantId} and provide actionable insights:
      
      Data: ${JSON.stringify(data, null, 2)}
      
      Please provide:
      1. Key trends and patterns
      2. Opportunities for improvement
      3. Potential risks or challenges
      4. Recommended actions
      5. Expected outcomes
      
      Format your response as a structured business report.
    `;

    const response = await this.chat({
      messages: [
        {
          role: 'system',
          content: 'You are an expert business analyst providing data-driven insights.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 2000,
    });

    return response.choices[0].message.content;
  }

  async generateEmailContent(
    tenantId: string,
    purpose: string,
    recipient: string,
    context: any
  ): Promise<string> {
    const prompt = `
      Generate a professional email for ${purpose} to ${recipient} for tenant ${tenantId}.
      
      Context: ${JSON.stringify(context, null, 2)}
      
      The email should:
      1. Be professional and engaging
      2. Include a clear subject line
      3. Have a proper greeting and closing
      4. Be concise and to the point
      5. Include a clear call to action
      
      Format the email with proper spacing and structure.
    `;

    const response = await this.chat({
      messages: [
        {
          role: 'system',
          content: 'You are a professional email writer specializing in business communications.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.7,
      maxTokens: 1000,
    });

    return response.choices[0].message.content;
  }

  async analyzeDocumentContent(tenantId: string, document: { name: string; content: string; type: string }): Promise<any> {
    const prompt = `
      Analyze the following document for tenant ${tenantId}:
      
      Document Name: ${document.name}
      Document Type: ${document.type}
      Content: ${document.content}
      
      Please provide:
      1. Document summary
      2. Key entities and information
      3. Sentiment analysis
      4. Category classification
      5. Extracted metadata
      6. Recommendations for processing
      
      Format your response as JSON.
    `;

    const response = await this.chat({
      messages: [
        {
          role: 'system',
          content: 'You are an expert document analyst providing structured insights.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 1500,
    });

    try {
      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      return {
        summary: response.choices[0].message.content,
        error: 'Failed to parse JSON response',
      };
    }
  }

  async generateWorkflowSuggestions(tenantId: string, currentWorkflows: any[], businessGoals: string[]): Promise<any> {
    const prompt = `
      Based on the current workflows and business goals for tenant ${tenantId}, suggest new automation opportunities:
      
      Current Workflows: ${JSON.stringify(currentWorkflows, null, 2)}
      Business Goals: ${JSON.stringify(businessGoals, null, 2)}
      
      Please suggest:
      1. New workflow ideas
      2. Improvements to existing workflows
      3. Integration opportunities
      4. Automation priorities
      5. Expected ROI estimates
      
      Format your response as JSON with actionable suggestions.
    `;

    const response = await this.chat({
      messages: [
        {
          role: 'system',
          content: 'You are a business process automation expert.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
      maxTokens: 2000,
    });

    try {
      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      return {
        suggestions: response.choices[0].message.content,
        error: 'Failed to parse JSON response',
      };
    }
  }
}

// Singleton instance
let aiOrchestrator: AIOrchestrator | null = null;

export function getAIOrchestrator(): AIOrchestrator {
  if (!aiOrchestrator) {
    aiOrchestrator = new AIOrchestrator();
  }
  return aiOrchestrator;
}