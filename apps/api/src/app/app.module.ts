import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { UserEntity } from './users/user.entity.js';
import { OrganizationEntity } from './organizations/organization.entity.js';
import { TaskEntity } from './tasks/task.entity.js';
import { AuditLogEntity } from './audit/audit-log.entity.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { UsersModule } from './users/users.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { SeedModule } from './seed/seed.module.js';

const ENTITIES = [UserEntity, OrganizationEntity, TaskEntity, AuditLogEntity];

@Module({
  imports: [
    // ── Config ────────────────────────────────────────────────────────────────
    // Loads .env into process.env. isGlobal = true means ConfigService is
    // available everywhere without re-importing ConfigModule.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // ── Database ──────────────────────────────────────────────────────────────
    // forRootAsync lets us inject ConfigService so env vars are resolved at
    // startup, not at module load time. Switching to PostgreSQL only requires
    // changing DB_TYPE and DATABASE_URL in .env — no code changes needed.
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService): TypeOrmModuleOptions => {
        const dbType = config.get<string>('DB_TYPE', 'sqlite');
        const isProduction = config.get<string>('NODE_ENV') === 'production';

        if (dbType === 'postgres') {
          return {
            type: 'postgres',
            url: config.getOrThrow<string>('DATABASE_URL'),
            entities: ENTITIES,
            // synchronize must be false in production — use migrations instead.
            synchronize: !isProduction,
            logging: !isProduction,
            ssl: isProduction ? { rejectUnauthorized: false } : false,
          };
        }

        // Default: better-sqlite3 for local development
        return {
          type: 'better-sqlite3',
          database: config.get<string>('DB_PATH', './data/dev.sqlite'),
          entities: ENTITIES,
          synchronize: !isProduction,
          logging: !isProduction,
        };
      },
    }),

    // ── Domain Modules ────────────────────────────────────────────────────────
    OrganizationsModule,
    UsersModule,
    TasksModule,
    AuditModule,
    AuthModule,

    // ── Dev-only: seed test data on first startup ─────────────────────────────
    // SeedService uses OnApplicationBootstrap and is idempotent, so it is safe
    // to leave enabled for the entire dev lifecycle.
    ...(process.env['NODE_ENV'] !== 'production' ? [SeedModule] : []),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // ── Global JWT guard ──────────────────────────────────────────────────────
    // Every route in the application requires a valid JWT by default.
    // Decorate any route/controller with @Public() to opt out.
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // ── Global RBAC guard ─────────────────────────────────────────────────────
    // Reads @Roles() and @Permissions() metadata. Runs after JwtAuthGuard so
    // req.user is guaranteed to be populated. Routes without @Roles/@Permissions
    // decorators pass through automatically — only JWT auth is required for them.
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
