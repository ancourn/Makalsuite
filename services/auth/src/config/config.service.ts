import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppConfigService {
  constructor(private configService: ConfigService) {}

  get databaseUrl(): string {
    return this.configService.get<string>('DATABASE_URL');
  }

  get jwtSecret(): string {
    return this.configService.get<string>('JWT_SECRET');
  }

  get jwtExpiresIn(): string {
    return this.configService.get<string>('JWT_EXPIRES_IN', '24h');
  }

  get keycloakUrl(): string {
    return this.configService.get<string>('KEYCLOAK_URL');
  }

  get keycloakRealm(): string {
    return this.configService.get<string>('KEYCLOAK_REALM');
  }

  get keycloakClientId(): string {
    return this.configService.get<string>('KEYCLOAK_CLIENT_ID');
  }

  get keycloakClientSecret(): string {
    return this.configService.get<string>('KEYCLOAK_CLIENT_SECRET');
  }

  get frontendUrl(): string {
    return this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
  }

  get redisUrl(): string {
    return this.configService.get<string>('REDIS_URL');
  }

  get isDevelopment(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'development';
  }

  get isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }
}