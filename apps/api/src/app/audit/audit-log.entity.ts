import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { IAuditLog, Role } from '@secure/data';

@Entity('audit_logs')
export class AuditLogEntity implements IAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** ID of the user who triggered the action. */
  @Column()
  userId!: string;

  /** Role the user held at the time of the action (snapshot — survives role changes). */
  @Column({ type: 'varchar' })
  role!: Role;

  /** Verb describing the operation, e.g. "task.create", "task.delete". */
  @Column()
  action!: string;

  /** Resource type, e.g. "task", "user". */
  @Column()
  resource!: string;

  /** ID of the affected resource (nullable for list/read actions). */
  @Column({ nullable: true, type: 'varchar' })
  resourceId!: string | undefined;

  /** Optional JSON string with additional context (diff, query params, etc.). */
  @Column({ nullable: true, type: 'varchar' })
  details!: string | undefined;

  @CreateDateColumn()
  createdAt!: Date;
}
