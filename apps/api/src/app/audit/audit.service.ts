import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IAuditLog } from '@secure/data';
import { AuditLogEntity } from './audit-log.entity.js';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly auditRepo: Repository<AuditLogEntity>,
  ) {}

  /**
   * Writes a single audit entry. Called from controllers on every
   * mutating endpoint (create, update, delete) and on auth events.
   */
  async log(entry: Omit<IAuditLog, 'id' | 'createdAt'>): Promise<void> {
    await this.auditRepo.save(entry);
  }

  /** Returns all audit logs. Access restricted to Owner/Admin by the guard. */
  async findAll(): Promise<AuditLogEntity[]> {
    return this.auditRepo.find({ order: { createdAt: 'DESC' } });
  }
}
