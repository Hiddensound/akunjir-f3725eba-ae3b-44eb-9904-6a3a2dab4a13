import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './user.entity.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity])],
  providers: [UsersService],
  // Exported so AuthModule and TasksModule can inject UsersService
  // for JWT validation and org-scoped task ownership checks.
  exports: [UsersService],
})
export class UsersModule {}
