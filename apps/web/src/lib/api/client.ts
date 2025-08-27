import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// Create axios instance with default config
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
apiClient.interceptors.request.use(
  (config) => {
    // Get token from localStorage (client-side)
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('access_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      
      // Add tenant context
      const tenant = localStorage.getItem('tenant');
      if (tenant) {
        const tenantData = JSON.parse(tenant);
        config.headers['X-Tenant-ID'] = tenantData.id;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle auth errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    
    // Handle 401 Unauthorized errors
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        // Try to refresh the token
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
          const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refresh_token: refreshToken,
          });
          
          const { access_token } = response.data;
          localStorage.setItem('access_token', access_token);
          
          // Retry the original request
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          return apiClient(originalRequest);
        }
      } catch (refreshError) {
        // If refresh fails, redirect to login
        if (typeof window !== 'undefined') {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('user');
          localStorage.removeItem('tenant');
          window.location.href = '/';
        }
      }
    }
    
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (credentials: { email: string; password: string; tenant_id?: string }) =>
    apiClient.post('/auth/login', credentials),
  
  register: (userData: { 
    email: string; 
    password: string; 
    first_name: string; 
    last_name: string; 
    tenant_name?: string; 
  }) =>
    apiClient.post('/auth/register', userData),
  
  refreshToken: (refreshToken: string) =>
    apiClient.post('/auth/refresh', { refresh_token: refreshToken }),
  
  logout: () =>
    apiClient.post('/auth/logout'),
  
  getProfile: () =>
    apiClient.get('/auth/profile'),
};

// CRM API
export const crmAPI = {
  // Contacts
  getContacts: (params?: any) =>
    apiClient.get('/crm/contacts', { params }),
  
  getContact: (id: string) =>
    apiClient.get(`/crm/contacts/${id}`),
  
  createContact: (data: any) =>
    apiClient.post('/crm/contacts', data),
  
  updateContact: (id: string, data: any) =>
    apiClient.put(`/crm/contacts/${id}`, data),
  
  deleteContact: (id: string) =>
    apiClient.delete(`/crm/contacts/${id}`),
  
  // Companies
  getCompanies: (params?: any) =>
    apiClient.get('/crm/companies', { params }),
  
  getCompany: (id: string) =>
    apiClient.get(`/crm/companies/${id}`),
  
  createCompany: (data: any) =>
    apiClient.post('/crm/companies', data),
  
  updateCompany: (id: string, data: any) =>
    apiClient.put(`/crm/companies/${id}`, data),
  
  deleteCompany: (id: string) =>
    apiClient.delete(`/crm/companies/${id}`),
  
  // Deals
  getDeals: (params?: any) =>
    apiClient.get('/crm/deals', { params }),
  
  getDeal: (id: string) =>
    apiClient.get(`/crm/deals/${id}`),
  
  createDeal: (data: any) =>
    apiClient.post('/crm/deals', data),
  
  updateDeal: (id: string, data: any) =>
    apiClient.put(`/crm/deals/${id}`, data),
  
  deleteDeal: (id: string) =>
    apiClient.delete(`/crm/deals/${id}`),
};

// Mail API
export const mailAPI = {
  getEmails: (params?: any) =>
    apiClient.get('/mail/emails', { params }),
  
  getEmail: (id: string) =>
    apiClient.get(`/mail/emails/${id}`),
  
  sendEmail: (data: any) =>
    apiClient.post('/mail/emails', data),
  
  updateEmail: (id: string, data: any) =>
    apiClient.put(`/mail/emails/${id}`, data),
  
  deleteEmail: (id: string) =>
    apiClient.delete(`/mail/emails/${id}`),
};

// Documents API
export const documentsAPI = {
  getDocuments: (params?: any) =>
    apiClient.get('/documents', { params }),
  
  getDocument: (id: string) =>
    apiClient.get(`/documents/${id}`),
  
  uploadDocument: (data: FormData) =>
    apiClient.post('/documents', data, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }),
  
  updateDocument: (id: string, data: any) =>
    apiClient.put(`/documents/${id}`, data),
  
  deleteDocument: (id: string) =>
    apiClient.delete(`/documents/${id}`),
};

// Workflows API
export const workflowsAPI = {
  getWorkflows: (params?: any) =>
    apiClient.get('/workflows', { params }),
  
  getWorkflow: (id: string) =>
    apiClient.get(`/workflows/${id}`),
  
  createWorkflow: (data: any) =>
    apiClient.post('/workflows', data),
  
  updateWorkflow: (id: string, data: any) =>
    apiClient.put(`/workflows/${id}`, data),
  
  deleteWorkflow: (id: string) =>
    apiClient.delete(`/workflows/${id}`),
  
  executeWorkflow: (id: string, data?: any) =>
    apiClient.post(`/workflows/${id}/execute`, data),
};

// Utility functions
export const setAuthToken = (token: string) => {
  if (typeof window !== 'undefined') {
    localStorage.setItem('access_token', token);
  }
};

export const getAuthToken = () => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('access_token');
  }
  return null;
};

export const removeAuthToken = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    localStorage.removeItem('tenant');
  }
};

export default apiClient;