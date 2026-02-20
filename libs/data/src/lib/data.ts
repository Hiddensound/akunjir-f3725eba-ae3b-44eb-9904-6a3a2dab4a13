// ─── Enums ───────────────────────────────────────────────────────────────────

export enum Role {
  Owner = 'owner',
  Admin = 'admin',
  Viewer = 'viewer',
}

export enum TaskStatus {
  Todo = 'todo',
  InProgress = 'in_progress',
  Done = 'done',
}

export enum TaskCategory {
  Work = 'work',
  Personal = 'personal',
}

// ─── Assessment-required DTOs ─────────────────────────────────────────────────
// These are the canonical API contracts shared between the NestJS backend and
// Angular frontend. Field names are fixed by the assessment specification.

/** Represents a user as returned by the API. */
export interface UserDto {
  id: string;
  email: string;
  role: Role;
  organizationId: string;
}

/** Represents an organization node in the 2-level hierarchy. */
export interface OrganizationDto {
  id: string;
  name: string;
  /** null for top-level orgs; set to the parent org id for child orgs. */
  parentOrganizationId: string | null;
}

/** Represents a task as returned by the API. */
export interface TaskDto {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  status: TaskStatus;
  /** User id of the task creator / owner. */
  ownerId: string;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Payload for POST /auth/login. */
export interface LoginRequestDto {
  email: string;
  password: string;
}

/** Response from POST /auth/login. */
export interface LoginResponseDto {
  accessToken: string;
}

// ─── Extended internal types ──────────────────────────────────────────────────
// Richer shapes used internally by TypeORM entities and service layers.
// These extend or complement the DTOs above.

/** Full user entity shape (used by TypeORM entity and JWT payload). */
export interface IUser extends UserDto {
  name: string;
  createdAt: Date;
}

/** Full organization entity shape. */
export interface IOrganization extends OrganizationDto {
  createdAt: Date;
}

/** Full task entity shape including drag-and-drop order. */
export interface ITask extends TaskDto {
  assignedToId?: string;
  /** Zero-based position within the board column; used for drag-and-drop reordering. */
  order: number;
}

/** Audit log entry written on every mutating request. */
export interface IAuditLog {
  id: string;
  /** ID of the user who triggered the action. */
  userId: string;
  /** Role the user held at the time of the action. */
  role: Role;
  /** Verb describing the operation, e.g. "task.create", "task.delete". */
  action: string;
  /** Resource type, e.g. "task", "user". */
  resource: string;
  resourceId?: string;
  details?: string;
  createdAt: Date;
}

// ─── CRUD request DTOs ────────────────────────────────────────────────────────

export interface ICreateTaskDto {
  title: string;
  description?: string;
  status?: TaskStatus;
  category?: TaskCategory;
  organizationId: string;
  assignedToId?: string;
}

export interface IUpdateTaskDto {
  title?: string;
  description?: string;
  status?: TaskStatus;
  category?: TaskCategory;
  assignedToId?: string;
  order?: number;
}

/** Full auth response including the user object (used internally by services). */
export interface IAuthResponse extends LoginResponseDto {
  user: IUser;
}
