import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ITask, TaskCategory, TaskStatus } from '@secure/data';
import { UserEntity } from '../users/user.entity.js';
import { OrganizationEntity } from '../organizations/organization.entity.js';

@Entity('tasks')
export class TaskEntity implements ITask {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  title!: string;

  @Column({ default: '' })
  description!: string;

  @Column({ type: 'varchar' })
  category!: TaskCategory;

  @Column({ type: 'varchar' })
  status!: TaskStatus;

  /** FK to the user who created / owns the task. */
  @Column()
  ownerId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner!: UserEntity;

  @Column()
  organizationId!: string;

  @ManyToOne(() => OrganizationEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization!: OrganizationEntity;

  /** Optionally assigned to another user within the same organization. */
  @Column({ nullable: true, type: 'varchar' })
  assignedToId!: string | undefined;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignedToId' })
  assignedTo!: UserEntity | null;

  /** Zero-based position in the board column — used for drag-and-drop reordering. */
  @Column({ default: 0 })
  order!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
