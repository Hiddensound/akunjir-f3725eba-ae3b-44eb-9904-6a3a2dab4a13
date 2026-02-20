import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Role, TaskCategory, TaskStatus } from '@secure/data';
import { OrganizationEntity } from '../organizations/organization.entity.js';
import { UserEntity } from '../users/user.entity.js';
import { TaskEntity } from '../tasks/task.entity.js';

const BCRYPT_ROUNDS = 10;

/**
 * Seeds deterministic test data on first startup (dev only).
 * All operations are idempotent — presence of the root org is the guard.
 *
 * Seeded credentials (all passwords: "Password1!"):
 *   owner@example.com  → Role.Owner  → Acme Corp (root org)
 *   admin@example.com  → Role.Admin  → Engineering (child org)
 *   viewer@example.com → Role.Viewer → Engineering (child org)
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.seed();
  }

  async seed(): Promise<void> {
    // Guard: skip if any org already exists (idempotent check).
    const existingOrg = await this.orgRepo.findOne({ where: {} });
    if (existingOrg) {
      this.logger.log('Seed data already present — skipping.');
      return;
    }

    this.logger.log('Seeding initial data…');

    // ── Organizations ──────────────────────────────────────────────────────
    const rootOrg = await this.orgRepo.save(
      this.orgRepo.create({ name: 'Acme Corp', parentOrganizationId: null }),
    );

    const childOrg = await this.orgRepo.save(
      this.orgRepo.create({
        name: 'Engineering',
        parentOrganizationId: rootOrg.id,
      }),
    );

    this.logger.log(`Created orgs: "${rootOrg.name}" (root), "${childOrg.name}" (child)`);

    // ── Users ──────────────────────────────────────────────────────────────
    const passwordHash = await bcrypt.hash('Password1!', BCRYPT_ROUNDS);

    const owner = await this.userRepo.save(
      this.userRepo.create({
        email: 'owner@example.com',
        name: 'Alice Owner',
        passwordHash,
        role: Role.Owner,
        organizationId: rootOrg.id,
      }),
    );

    const admin = await this.userRepo.save(
      this.userRepo.create({
        email: 'admin@example.com',
        name: 'Bob Admin',
        passwordHash,
        role: Role.Admin,
        organizationId: childOrg.id,
      }),
    );

    const viewer = await this.userRepo.save(
      this.userRepo.create({
        email: 'viewer@example.com',
        name: 'Carol Viewer',
        passwordHash,
        role: Role.Viewer,
        organizationId: childOrg.id,
      }),
    );

    this.logger.log(
      `Created users: ${owner.email} (Owner), ${admin.email} (Admin), ${viewer.email} (Viewer)`,
    );

    // ── Tasks ──────────────────────────────────────────────────────────────
    await this.taskRepo.save([
      this.taskRepo.create({
        title: 'Design system architecture',
        description: 'Draft the high-level architecture for the new platform.',
        status: TaskStatus.InProgress,
        category: TaskCategory.Work,
        ownerId: owner.id,
        organizationId: rootOrg.id,
        order: 0,
      }),
      this.taskRepo.create({
        title: 'Review Q1 roadmap',
        description: 'Go through the Q1 roadmap and flag blockers.',
        status: TaskStatus.Done,
        category: TaskCategory.Work,
        ownerId: owner.id,
        organizationId: rootOrg.id,
        order: 1,
      }),
      this.taskRepo.create({
        title: 'Write unit tests for auth module',
        description: 'Cover JWT guard and permissions guard with Jest.',
        status: TaskStatus.Todo,
        category: TaskCategory.Work,
        ownerId: admin.id,
        organizationId: childOrg.id,
        order: 0,
      }),
      this.taskRepo.create({
        title: 'Update API documentation',
        description: 'Add examples for all task endpoints in the README.',
        status: TaskStatus.Todo,
        category: TaskCategory.Work,
        ownerId: admin.id,
        organizationId: childOrg.id,
        assignedToId: viewer.id,
        order: 1,
      }),
      this.taskRepo.create({
        title: 'Team retrospective notes',
        description: 'Capture action items from the last retro.',
        status: TaskStatus.InProgress,
        category: TaskCategory.Personal,
        ownerId: viewer.id,
        organizationId: childOrg.id,
        order: 2,
      }),
    ]);

    this.logger.log('Seeded 5 tasks across both organizations.');
    this.logger.log('─────────────────────────────────────────────');
    this.logger.log('Seed complete. Test credentials (password: Password1!):');
    this.logger.log('  owner@example.com  → Owner  → Acme Corp');
    this.logger.log('  admin@example.com  → Admin  → Engineering');
    this.logger.log('  viewer@example.com → Viewer → Engineering');
    this.logger.log('─────────────────────────────────────────────');
  }
}
