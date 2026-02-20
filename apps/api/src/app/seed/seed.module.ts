import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationEntity } from '../organizations/organization.entity.js';
import { UserEntity } from '../users/user.entity.js';
import { TaskEntity } from '../tasks/task.entity.js';
import { SeedService } from './seed.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([OrganizationEntity, UserEntity, TaskEntity]),
  ],
  providers: [SeedService],
})
export class SeedModule {}
