import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { IOrganization } from '@secure/data';

@Entity('organizations')
export class OrganizationEntity implements IOrganization {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  /**
   * null  → top-level organization (no parent)
   * string → child organization (one level deep max, enforced in service layer)
   */
  @Column({ nullable: true, type: 'varchar' })
  parentOrganizationId!: string | null;

  @ManyToOne(() => OrganizationEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parentOrganizationId' })
  parentOrganization!: OrganizationEntity | null;

  @CreateDateColumn()
  createdAt!: Date;
}
