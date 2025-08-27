import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // Extract tenant context from JWT token or headers
    const tenantId = req.headers['x-tenant-id'] as string || 
                     req.user?.tenant_id || 
                     req.body?.tenant_id;

    const userId = req.user?.id || req.headers['x-user-id'] as string;

    if (tenantId) {
      // Set tenant context in request for database access
      req['tenant_id'] = tenantId;
      req['user_id'] = userId;
      
      // Here you would typically set the PostgreSQL session variables
      // This would be done through your database connection setup
      // For example: SET app.current_tenant = 'tenant-uuid';
      // SET app.current_user = 'user-uuid';
    }

    next();
  }
}