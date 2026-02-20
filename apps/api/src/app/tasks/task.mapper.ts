import { TaskDto, TaskCategory, TaskStatus } from '@secure/data';
import { TaskEntity } from './task.entity.js';

/**
 * Maps a TaskEntity to the canonical TaskDto for API responses.
 * Only exposes the fields defined in the assessment contract.
 */
export function toTaskDto(entity: TaskEntity): TaskDto {
  return {
    id: entity.id,
    title: entity.title,
    description: entity.description,
    category: entity.category as TaskCategory,
    status: entity.status as TaskStatus,
    ownerId: entity.ownerId,
    organizationId: entity.organizationId,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}
