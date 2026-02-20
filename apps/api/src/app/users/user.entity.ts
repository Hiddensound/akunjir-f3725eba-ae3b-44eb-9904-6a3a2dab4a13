import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { IUser, Role } from '@secure/data';
import { OrganizationEntity } from '../organizations/organization.entity.js';

@Entity('users')
export class UserEntity implements IUser {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  name!: string;

  /**
   * bcrypt hash of the user's password.
   * NEVER included in API responses — omit this field from any serialized UserDto.
   */
  @Column({ select: false })
  passwordHash!: string;

  @Column({ type: 'varchar' })
  role!: Role;

  @Column()
  organizationId!: string;

  @ManyToOne(() => OrganizationEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organizationId' })
  organization!: OrganizationEntity;

  @CreateDateColumn()
  createdAt!: Date;
}
