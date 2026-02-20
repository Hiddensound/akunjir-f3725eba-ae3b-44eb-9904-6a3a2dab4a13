import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import {
  TaskDto,
  ICreateTaskDto,
  IUpdateTaskDto,
  TaskStatus,
  TaskCategory,
} from '@secure/data';

@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);
  private readonly tasksSubject = new BehaviorSubject<TaskDto[]>([]);

  /** Observable stream of the current task list. */
  readonly tasks$ = this.tasksSubject.asObservable();

  /** Synchronous snapshot. */
  get tasks(): TaskDto[] {
    return this.tasksSubject.value;
  }

  // ── Display-label helpers (V0 parity) ────────────────────────────────

  static readonly STATUS_LABELS: Record<TaskStatus, string> = {
    [TaskStatus.Todo]: 'Todo',
    [TaskStatus.InProgress]: 'In Progress',
    [TaskStatus.Done]: 'Done',
  };

  static readonly CATEGORY_LABELS: Record<TaskCategory, string> = {
    [TaskCategory.Work]: 'Work',
    [TaskCategory.Personal]: 'Personal',
  };

  // ── CRUD ──────────────────────────────────────────────────────────────

  loadTasks(): Observable<TaskDto[]> {
    return this.http
      .get<TaskDto[]>('/api/tasks')
      .pipe(tap((tasks) => this.tasksSubject.next(tasks)));
  }

  createTask(dto: ICreateTaskDto): Observable<TaskDto> {
    return this.http
      .post<TaskDto>('/api/tasks', dto)
      .pipe(tap((task) => this.tasksSubject.next([...this.tasks, task])));
  }

  updateTask(id: string, dto: IUpdateTaskDto): Observable<TaskDto> {
    return this.http.put<TaskDto>(`/api/tasks/${id}`, dto).pipe(
      tap((updated) => {
        const tasks = this.tasks.map((t) => (t.id === id ? updated : t));
        this.tasksSubject.next(tasks);
      })
    );
  }

  deleteTask(id: string): Observable<void> {
    return this.http.delete<void>(`/api/tasks/${id}`).pipe(
      tap(() => {
        this.tasksSubject.next(this.tasks.filter((t) => t.id !== id));
      })
    );
  }
}
