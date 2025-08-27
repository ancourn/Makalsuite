'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authAPI } from '@/lib/api/client';

interface User {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  roles: string[];
}

interface Tenant {
  id: string;
  name: string;
  domain: string;
}

interface AuthContextType {
  user: User | null;
  tenant: Tenant | null;
  isLoading: boolean;
  login: (credentials: { email: string; password: string; tenant_id?: string }) => Promise<void>;
  register: (userData: { 
    email: string; 
    password: string; 
    first_name: string; 
    last_name: string; 
    tenant_name?: string; 
  }) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for existing auth state on mount
    const token = localStorage.getItem('access_token');
    const userData = localStorage.getItem('user');
    const tenantData = localStorage.getItem('tenant');

    if (token && userData && tenantData) {
      setUser(JSON.parse(userData));
      setTenant(JSON.parse(tenantData));
    }
    setIsLoading(false);
  }, []);

  const login = async (credentials: { email: string; password: string; tenant_id?: string }) => {
    try {
      const response = await authAPI.login(credentials);
      const { access_token, refresh_token, user, tenant } = response.data;

      // Store auth data
      localStorage.setItem('access_token', access_token);
      localStorage.setItem('refresh_token', refresh_token);
      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('tenant', JSON.stringify(tenant));

      setUser(user);
      setTenant(tenant);
    } catch (error) {
      throw error;
    }
  };

  const register = async (userData: { 
    email: string; 
    password: string; 
    first_name: string; 
    last_name: string; 
    tenant_name?: string; 
  }) => {
    try {
      const response = await authAPI.register(userData);
      const { access_token, refresh_token, user, tenant } = response.data;

      // Store auth data
      localStorage.setItem('access_token', access_token);
      localStorage.setItem('refresh_token', refresh_token);
      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('tenant', JSON.stringify(tenant));

      setUser(user);
      setTenant(tenant);
    } catch (error) {
      throw error;
    }
  };

  const logout = () => {
    // Clear auth data
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    localStorage.removeItem('tenant');

    setUser(null);
    setTenant(null);
  };

  const value: AuthContextType = {
    user,
    tenant,
    isLoading,
    login,
    register,
    logout,
    isAuthenticated: !!user && !!tenant,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}