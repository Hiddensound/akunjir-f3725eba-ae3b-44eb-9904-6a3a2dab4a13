import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskEntity } from './task.entity.js';
import { TasksService } from './tasks.service.js';
import { TasksController } from './tasks.controller.js';
import { AuditModule } from '../audit/audit.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';

@Module({
  // OrganizationsModule → OrganizationsService for org hierarchy (accessible org IDs).
  // AuditModule         → AuditService for write-endpoint audit logging (Phase 6.2).
  imports: [
    TypeOrmModule.forFeature([TaskEntity]),
    OrganizationsModule,
    AuditModule,
  ],
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
