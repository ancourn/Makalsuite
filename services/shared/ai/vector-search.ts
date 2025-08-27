import { getAIOrchestrator } from './orchestrator';

export interface VectorDocument {
  id: string;
  tenant_id: string;
  content: string;
  metadata: Record<string, any>;
  embedding: number[];
  created_at: Date;
  updated_at: Date;
}

export interface SearchResult {
  id: string;
  tenant_id: string;
  content: string;
  metadata: Record<string, any>;
  score: number;
  highlights: string[];
}

export interface SearchOptions {
  limit?: number;
  threshold?: number;
  filter?: Record<string, any>;
  includeMetadata?: boolean;
}

export class VectorSearchService {
  private aiOrchestrator = getAIOrchestrator();
  private documents: Map<string, VectorDocument> = new Map();
  private embeddings: Map<string, number[]> = new Map();

  constructor() {
    this.initializeService();
  }

  private async initializeService(): Promise<void> {
    console.log('Initializing Vector Search Service...');
    // Initialize with sample documents if needed
    await this.loadSampleDocuments();
  }

  async generateEmbedding(text: string): Promise<number[]> {
    try {
      // Use AI to generate embedding
      const response = await this.aiOrchestrator.chat({
        messages: [
          {
            role: 'system',
            content: 'You are a text embedding generator. Convert the given text into a numerical embedding representation.',
          },
          {
            role: 'user',
            content: `Generate embedding for: ${text}`,
          },
        ],
        temperature: 0.1,
        maxTokens: 100,
      });

      // Parse the response to extract embedding (simplified for demo)
      // In production, you'd use a proper embedding model
      const embedding = this.textToEmbedding(text);
      return embedding;
    } catch (error) {
      console.error('Failed to generate embedding:', error);
      // Fallback to simple text-based embedding
      return this.textToEmbedding(text);
    }
  }

  private textToEmbedding(text: string): number[] {
    // Simple text-to-embedding conversion (for demo purposes)
    // In production, use proper embedding models like OpenAI's text-embedding-ada-002
    const words = text.toLowerCase().split(/\s+/);
    const embedding: number[] = [];
    
    // Create a simple 1536-dimensional embedding (matching OpenAI's size)
    for (let i = 0; i < 1536; i++) {
      const wordIndex = i % words.length;
      const charCodeSum = words[wordIndex]?.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) || 0;
      embedding.push((charCodeSum % 100) / 100); // Normalize to 0-1 range
    }
    
    return embedding;
  }

  async addDocument(document: Omit<VectorDocument, 'embedding' | 'created_at' | 'updated_at'>): Promise<string> {
    const id = document.id || `doc-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Generate embedding for the document content
    const embedding = await this.generateEmbedding(document.content);
    
    const vectorDocument: VectorDocument = {
      id,
      tenant_id: document.tenant_id,
      content: document.content,
      metadata: document.metadata,
      embedding,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.documents.set(id, vectorDocument);
    this.embeddings.set(id, embedding);

    console.log(`Document added to vector search: ${id}`);
    return id;
  }

  async updateDocument(id: string, updates: Partial<VectorDocument>): Promise<boolean> {
    const document = this.documents.get(id);
    if (!document) {
      return false;
    }

    // Update document fields
    const updatedDocument = {
      ...document,
      ...updates,
      updated_at: new Date(),
    };

    // Regenerate embedding if content changed
    if (updates.content && updates.content !== document.content) {
      updatedDocument.embedding = await this.generateEmbedding(updates.content);
    }

    this.documents.set(id, updatedDocument);
    this.embeddings.set(id, updatedDocument.embedding);

    console.log(`Document updated in vector search: ${id}`);
    return true;
  }

  async deleteDocument(id: string): Promise<boolean> {
    const deleted = this.documents.delete(id) && this.embeddings.delete(id);
    
    if (deleted) {
      console.log(`Document deleted from vector search: ${id}`);
    }
    
    return deleted;
  }

  async search(
    query: string,
    tenantId: string,
    options: SearchOptions = {}
  ): Promise<SearchResult[]> {
    // Generate embedding for the query
    const queryEmbedding = await this.generateEmbedding(query);

    // Calculate similarity scores for all documents in the tenant
    const results: SearchResult[] = [];

    for (const [id, document] of this.documents) {
      if (document.tenant_id !== tenantId) {
        continue;
      }

      // Apply filters if provided
      if (options.filter) {
        let matchesFilter = true;
        for (const [key, value] of Object.entries(options.filter)) {
          if (document.metadata[key] !== value) {
            matchesFilter = false;
            break;
          }
        }
        if (!matchesFilter) {
          continue;
        }
      }

      // Calculate cosine similarity
      const similarity = this.cosineSimilarity(queryEmbedding, document.embedding);
      
      if (similarity >= (options.threshold || 0.5)) {
        const highlights = this.extractHighlights(query, document.content);
        
        results.push({
          id,
          tenant_id: document.tenant_id,
          content: options.includeMetadata ? document.content : this.generateSnippet(document.content, query),
          metadata: options.includeMetadata ? document.metadata : {},
          score: similarity,
          highlights,
        });
      }
    }

    // Sort by score and limit results
    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, options.limit || 10);
  }

  private cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (vecA.length !== vecB.length) {
      return 0;
    }

    let dotProduct = 0;
    let magnitudeA = 0;
    let magnitudeB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      magnitudeA += vecA[i] * vecA[i];
      magnitudeB += vecB[i] * vecB[i];
    }

    magnitudeA = Math.sqrt(magnitudeA);
    magnitudeB = Math.sqrt(magnitudeB);

    if (magnitudeA === 0 || magnitudeB === 0) {
      return 0;
    }

    return dotProduct / (magnitudeA * magnitudeB);
  }

  private extractHighlights(query: string, content: string): string[] {
    const queryWords = query.toLowerCase().split(/\s+/);
    const contentLower = content.toLowerCase();
    const highlights: string[] = [];

    for (const word of queryWords) {
      if (word.length < 3) continue; // Skip very short words
      
      const index = contentLower.indexOf(word);
      if (index !== -1) {
        const start = Math.max(0, index - 50);
        const end = Math.min(content.length, index + word.length + 50);
        const snippet = content.substring(start, end);
        highlights.push(`...${snippet}...`);
      }
    }

    return highlights.slice(0, 3); // Return top 3 highlights
  }

  private generateSnippet(content: string, query: string): string {
    const queryWords = query.toLowerCase().split(/\s+/);
    const contentLower = content.toLowerCase();
    
    // Find the best matching section
    let bestIndex = -1;
    let bestScore = 0;

    for (const word of queryWords) {
      if (word.length < 3) continue;
      
      const index = contentLower.indexOf(word);
      if (index !== -1) {
        const score = word.length;
        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      }
    }

    if (bestIndex === -1) {
      // Return first 200 characters if no match found
      return content.length > 200 ? content.substring(0, 200) + '...' : content;
    }

    const start = Math.max(0, bestIndex - 100);
    const end = Math.min(content.length, bestIndex + 100);
    let snippet = content.substring(start, end);

    if (start > 0) snippet = '...' + snippet;
    if (end < content.length) snippet = snippet + '...';

    return snippet;
  }

  async semanticSearch(
    query: string,
    tenantId: string,
    options: SearchOptions = {}
  ): Promise<SearchResult[]> {
    // Use AI to understand the semantic meaning of the query
    const semanticQuery = await this.aiOrchestrator.chat({
      messages: [
        {
          role: 'system',
          content: 'You are a semantic search expert. Expand the user\'s query to include related concepts and synonyms.',
        },
        {
          role: 'user',
          content: `Expand this search query for semantic search: "${query}"`,
        },
      ],
      temperature: 0.3,
      maxTokens: 100,
    });

    const expandedQuery = semanticQuery.choices[0].message.content;
    
    // Combine original and expanded queries
    const combinedQuery = `${query} ${expandedQuery}`;
    
    return this.search(combinedQuery, tenantId, options);
  }

  async getSimilarDocuments(documentId: string, tenantId: string, limit: number = 5): Promise<SearchResult[]> {
    const document = this.documents.get(documentId);
    if (!document || document.tenant_id !== tenantId) {
      return [];
    }

    const results: SearchResult[] = [];

    for (const [id, doc] of this.documents) {
      if (id === documentId || doc.tenant_id !== tenantId) {
        continue;
      }

      const similarity = this.cosineSimilarity(document.embedding, doc.embedding);
      
      if (similarity > 0.3) { // Threshold for similarity
        results.push({
          id,
          tenant_id: doc.tenant_id,
          content: doc.content.substring(0, 200) + (doc.content.length > 200 ? '...' : ''),
          metadata: doc.metadata,
          score: similarity,
          highlights: [],
        });
      }
    }

    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async clusterDocuments(tenantId: string, numClusters: number = 5): Promise<any[]> {
    const tenantDocuments = Array.from(this.documents.values())
      .filter(doc => doc.tenant_id === tenantId);

    if (tenantDocuments.length === 0) {
      return [];
    }

    // Simple clustering based on similarity (for demo purposes)
    // In production, use proper clustering algorithms like K-means
    const clusters: any[] = [];
    const usedDocuments = new Set<string>();

    for (let i = 0; i < Math.min(numClusters, tenantDocuments.length); i++) {
      // Find a document that hasn't been clustered yet
      const remainingDocs = tenantDocuments.filter(doc => !usedDocuments.has(doc.id));
      if (remainingDocs.length === 0) break;

      const centroidDoc = remainingDocs[0];
      const cluster = {
        id: `cluster-${i}`,
        centroid: centroidDoc.embedding,
        documents: [centroidDoc],
        representative: centroidDoc.content.substring(0, 100) + '...',
      };

      usedDocuments.add(centroidDoc.id);

      // Find similar documents to add to cluster
      for (const doc of remainingDocs.slice(1)) {
        if (usedDocuments.has(doc.id)) continue;

        const similarity = this.cosineSimilarity(centroidDoc.embedding, doc.embedding);
        if (similarity > 0.6) {
          cluster.documents.push(doc);
          usedDocuments.add(doc.id);
        }
      }

      clusters.push(cluster);
    }

    return clusters;
  }

  private async loadSampleDocuments(): Promise<void> {
    // Load some sample documents for testing
    const sampleDocs = [
      {
        tenant_id: 'sample-tenant',
        content: 'Kaldrix Suite is a comprehensive business platform that includes CRM, email management, document handling, and workflow automation.',
        metadata: { type: 'description', category: 'product' },
      },
      {
        tenant_id: 'sample-tenant',
        content: 'The CRM module helps manage customer relationships, track leads, and analyze sales performance.',
        metadata: { type: 'feature', category: 'crm' },
      },
      {
        tenant_id: 'sample-tenant',
        content: 'Email integration allows seamless communication with customers and automated email campaigns.',
        metadata: { type: 'feature', category: 'email' },
      },
    ];

    for (const doc of sampleDocs) {
      await this.addDocument(doc);
    }
  }

  // Statistics and monitoring
  getStatistics(): any {
    const tenantStats = new Map<string, number>();
    
    for (const doc of this.documents.values()) {
      tenantStats.set(doc.tenant_id, (tenantStats.get(doc.tenant_id) || 0) + 1);
    }

    return {
      totalDocuments: this.documents.size,
      totalEmbeddings: this.embeddings.size,
      tenants: Array.from(tenantStats.keys()),
      documentsPerTenant: Object.fromEntries(tenantStats),
    };
  }
}

// Singleton instance
let vectorSearchService: VectorSearchService | null = null;

export function getVectorSearchService(): VectorSearchService {
  if (!vectorSearchService) {
    vectorSearchService = new VectorSearchService();
  }
  return vectorSearchService;
}