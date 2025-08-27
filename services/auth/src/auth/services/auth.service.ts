import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { User } from '../database/entities/user.entity';
import { Tenant } from '../database/entities/tenant.entity';
import { TenantUser } from '../database/entities/tenant-user.entity';
import { LoginDto, RegisterDto, RefreshTokenDto } from './dto/auth.dto';
import { AppConfigService } from '../config/config.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Tenant)
    private tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantUser)
    private tenantUserRepository: Repository<TenantUser>,
    private jwtService: JwtService,
    private configService: AppConfigService,
  ) {}

  async validateUser(email: string, password: string): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { email, is_active: true },
      select: ['id', 'email', 'password_hash', 'first_name', 'last_name', 'roles'],
    });

    if (user && await user.comparePassword(password)) {
      return user;
    }
    return null;
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(loginDto.email, loginDto.password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Find tenant context
    let tenant = null;
    if (loginDto.tenant_id) {
      tenant = await this.tenantRepository.findOne({
        where: { id: loginDto.tenant_id, status: 'active' },
      });
    } else {
      // Get first active tenant for user
      const tenantUser = await this.tenantUserRepository.findOne({
        where: { user_id: user.id, is_active: true },
        relations: ['tenant'],
      });
      tenant = tenantUser?.tenant;
    }

    if (!tenant) {
      throw new UnauthorizedException('No active tenant found');
    }

    // Update last login
    await this.userRepository.update(user.id, {
      last_login_at: new Date(),
    });

    // Generate tokens
    const payload = {
      sub: user.id,
      email: user.email,
      tenant_id: tenant.id,
      roles: user.roles,
    };

    const access_token = this.jwtService.sign(payload);
    const refresh_token = this.jwtService.sign(
      { sub: user.id, type: 'refresh' },
      { expiresIn: '7d' },
    );

    // Store refresh token
    await this.userRepository.update(user.id, { refresh_token });

    return {
      access_token,
      refresh_token,
      user: user.toJSON(),
      tenant: {
        id: tenant.id,
        name: tenant.name,
        domain: tenant.domain,
      },
    };
  }

  async register(registerDto: RegisterDto) {
    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: { email: registerDto.email },
    });

    if (existingUser) {
      throw new ConflictException('User already exists');
    }

    // Create user
    const user = this.userRepository.create({
      email: registerDto.email,
      password_hash: registerDto.password,
      first_name: registerDto.first_name,
      last_name: registerDto.last_name,
      roles: ['user'],
      email_verified: false,
    });

    await this.userRepository.save(user);

    // Create or join tenant
    let tenant: Tenant;
    if (registerDto.tenant_name) {
      // Create new tenant
      tenant = this.tenantRepository.create({
        name: registerDto.tenant_name,
        domain: `${registerDto.tenant_name.toLowerCase().replace(/\s+/g, '-')}.localhost`,
      });
      await this.tenantRepository.save(tenant);
    } else {
      // Join default tenant or create one
      tenant = await this.tenantRepository.findOne({
        where: { name: 'Default Tenant' },
      });

      if (!tenant) {
        tenant = this.tenantRepository.create({
          name: 'Default Tenant',
          domain: 'localhost',
        });
        await this.tenantRepository.save(tenant);
      }
    }

    // Create tenant user association
    const tenantUser = this.tenantUserRepository.create({
      tenant_id: tenant.id,
      user_id: user.id,
      role: registerDto.tenant_name ? 'owner' : 'member',
      is_active: true,
    });
    await this.tenantUserRepository.save(tenantUser);

    // Generate tokens
    const payload = {
      sub: user.id,
      email: user.email,
      tenant_id: tenant.id,
      roles: user.roles,
    };

    const access_token = this.jwtService.sign(payload);
    const refresh_token = this.jwtService.sign(
      { sub: user.id, type: 'refresh' },
      { expiresIn: '7d' },
    );

    // Store refresh token
    await this.userRepository.update(user.id, { refresh_token });

    return {
      access_token,
      refresh_token,
      user: user.toJSON(),
      tenant: {
        id: tenant.id,
        name: tenant.name,
        domain: tenant.domain,
      },
    };
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto) {
    try {
      const payload = this.jwtService.verify(refreshTokenDto.refresh_token);
      
      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = await this.userRepository.findOne({
        where: { id: payload.sub, is_active: true, refresh_token: refreshTokenDto.refresh_token },
      });

      if (!user) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Get user's active tenant
      const tenantUser = await this.tenantUserRepository.findOne({
        where: { user_id: user.id, is_active: true },
        relations: ['tenant'],
      });

      if (!tenantUser) {
        throw new UnauthorizedException('No active tenant found');
      }

      // Generate new access token
      const newPayload = {
        sub: user.id,
        email: user.email,
        tenant_id: tenantUser.tenant.id,
        roles: user.roles,
      };

      const access_token = this.jwtService.sign(newPayload);

      return {
        access_token,
        user: user.toJSON(),
        tenant: {
          id: tenantUser.tenant.id,
          name: tenantUser.tenant.name,
          domain: tenantUser.tenant.domain,
        },
      };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string) {
    await this.userRepository.update(userId, { refresh_token: null });
    return { message: 'Logged out successfully' };
  }

  async validateToken(token: string) {
    try {
      return this.jwtService.verify(token);
    } catch (error) {
      throw new UnauthorizedException('Invalid token');
    }
  }
}