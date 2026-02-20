import { Component, inject, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { TaskService } from '../../services/task.service';
import { TaskBoardComponent } from '../../components/task-board/task-board.component';
import { TaskFiltersComponent } from '../../components/task-filters/task-filters.component';
import { TaskFormModalComponent } from '../../components/task-form-modal/task-form-modal.component';
import {
  TaskDto,
  TaskStatus,
  TaskCategory,
  ICreateTaskDto,
  IUpdateTaskDto,
  Role,
} from '@secure/data';

interface Filters {
  search: string;
  category: TaskCategory | 'all';
  status: TaskStatus | 'all';
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    TaskBoardComponent,
    TaskFiltersComponent,
    TaskFormModalComponent,
  ],
  template: `
    <!-- ─── Header ─────────────────────────────────────────────────────── -->
    <header
      class="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60"
    >
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex items-center justify-between h-16">
          <div class="flex items-center gap-3">
            <div
              class="flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
            >
              T
            </div>
            <h1 class="text-lg font-semibold text-foreground">Task Manager</h1>
          </div>

          <div class="flex items-center gap-3">
            <!-- User badge -->
            @if (authService.currentUser$ | async; as user) {
            <div class="hidden sm:flex items-center gap-2 text-sm">
              <div
                class="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-medium text-xs"
              >
                {{ user.email.charAt(0).toUpperCase() }}
              </div>
              <div class="flex flex-col">
                <span class="text-foreground font-medium leading-tight">{{
                  user.email
                }}</span>
                <span class="text-muted-foreground text-xs capitalize">{{
                  user.role
                }}</span>
              </div>
            </div>
            }

            <!-- Dark-mode toggle -->
            <button
              (click)="toggleDarkMode()"
              class="p-2 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
              title="Toggle dark mode"
            >
              @if (isDarkMode) {
              <svg
                class="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
              } @else {
              <svg
                class="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                />
              </svg>
              }
            </button>

            <!-- Logout -->
            <button
              (click)="authService.logout()"
              class="p-2 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
              title="Sign out"
            >
              <svg
                class="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- ─── Main Content ───────────────────────────────────────────────── -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <!-- Stats cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          class="bg-card border border-border rounded-xl p-4 flex items-center gap-4"
        >
          <div
            class="w-10 h-10 rounded-lg flex items-center justify-center text-white"
            style="background-color: hsl(var(--chart-1))"
          >
            <svg
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              />
            </svg>
          </div>
          <div>
            <p class="text-2xl font-bold text-foreground">{{ todoCount }}</p>
            <p class="text-sm text-muted-foreground">Todo</p>
          </div>
        </div>

        <div
          class="bg-card border border-border rounded-xl p-4 flex items-center gap-4"
        >
          <div
            class="w-10 h-10 rounded-lg flex items-center justify-center text-white"
            style="background-color: hsl(var(--chart-2))"
          >
            <svg
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <div>
            <p class="text-2xl font-bold text-foreground">
              {{ inProgressCount }}
            </p>
            <p class="text-sm text-muted-foreground">In Progress</p>
          </div>
        </div>

        <div
          class="bg-card border border-border rounded-xl p-4 flex items-center gap-4"
        >
          <div
            class="w-10 h-10 rounded-lg flex items-center justify-center text-white"
            style="background-color: hsl(var(--chart-3))"
          >
            <svg
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <div>
            <p class="text-2xl font-bold text-foreground">{{ doneCount }}</p>
            <p class="text-sm text-muted-foreground">Done</p>
          </div>
        </div>
      </div>

      <!-- Toolbar: filters + create button -->
      <div
        class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <app-task-filters (filtersChange)="onFiltersChange($event)" />

        @if (canCreateTask) {
        <button
          (click)="openCreateModal()"
          class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors text-sm shrink-0"
        >
          <svg
            class="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 4v16m8-8H4"
            />
          </svg>
          New Task
          <kbd
            class="hidden sm:inline-flex items-center px-1.5 py-0.5 text-xs bg-primary-foreground/20 rounded ml-1"
            >⌘N</kbd
          >
        </button>
        }
      </div>

      <!-- Kanban board -->
      <app-task-board
        [tasks]="filteredTasks"
        [canEdit]="canCreateTask"
        (taskEdit)="openEditModal($event)"
        (taskDelete)="onDeleteTask($event)"
        (taskMove)="onMoveTask($event)"
      />
    </main>

    <!-- Create / Edit modal -->
    @if (showModal) {
    <app-task-form-modal
      [task]="editingTask"
      (save)="onSaveTask($event)"
      (close)="closeModal()"
    />
    }
  `,
})
export class DashboardComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  private readonly taskService = inject(TaskService);

  tasks: TaskDto[] = [];
  filters: Filters = { search: '', category: 'all', status: 'all' };
  showModal = false;
  editingTask: TaskDto | null = null;
  isDarkMode = false;

  // ── Computed helpers ──────────────────────────────────────────────────

  get filteredTasks(): TaskDto[] {
    return this.tasks.filter((task) => {
      const matchesSearch =
        !this.filters.search ||
        task.title.toLowerCase().includes(this.filters.search.toLowerCase()) ||
        task.description
          ?.toLowerCase()
          .includes(this.filters.search.toLowerCase());
      const matchesCategory =
        this.filters.category === 'all' ||
        task.category === this.filters.category;
      const matchesStatus =
        this.filters.status === 'all' || task.status === this.filters.status;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }

  get todoCount(): number {
    return this.tasks.filter((t) => t.status === TaskStatus.Todo).length;
  }
  get inProgressCount(): number {
    return this.tasks.filter((t) => t.status === TaskStatus.InProgress).length;
  }
  get doneCount(): number {
    return this.tasks.filter((t) => t.status === TaskStatus.Done).length;
  }

  get canCreateTask(): boolean {
    const user = this.authService.currentUser;
    return !!user && user.role !== Role.Viewer;
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────

  ngOnInit(): void {
    // Restore user profile if not yet loaded
    if (!this.authService.currentUser) {
      this.authService.tryRestoreSession().subscribe();
    }
    this.loadTasks();
    this.initDarkMode();
  }

  ngOnDestroy(): void {
    /* placeholder for future subscriptions cleanup */
  }

  // ── Keyboard shortcuts (V0 parity: ⌘N, /) ────────────────────────────

  @HostListener('document:keydown', ['$event'])
  handleKeyboardShortcut(event: KeyboardEvent): void {
    // ⌘N / Ctrl+N → open create modal
    if ((event.metaKey || event.ctrlKey) && event.key === 'n') {
      event.preventDefault();
      if (this.canCreateTask) this.openCreateModal();
    }
    // "/" → focus search input (unless already in a text field)
    if (
      event.key === '/' &&
      !(
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      )
    ) {
      event.preventDefault();
      document.querySelector<HTMLInputElement>('[data-search-input]')?.focus();
    }
  }

  // ── Data loading ──────────────────────────────────────────────────────

  loadTasks(): void {
    this.taskService.loadTasks().subscribe({
      next: (tasks) => (this.tasks = tasks),
      error: (err) => console.error('Failed to load tasks:', err),
    });
  }

  // ── Filter handling ───────────────────────────────────────────────────

  onFiltersChange(filters: Filters): void {
    this.filters = filters;
  }

  // ── Modal handling ────────────────────────────────────────────────────

  openCreateModal(): void {
    this.editingTask = null;
    this.showModal = true;
  }

  openEditModal(task: TaskDto): void {
    this.editingTask = task;
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingTask = null;
  }

  // ── Task mutations ────────────────────────────────────────────────────

  onSaveTask(data: {
    title: string;
    description: string;
    status: TaskStatus;
    category: TaskCategory;
  }): void {
    const user = this.authService.currentUser;
    if (!user) return;

    if (this.editingTask) {
      const dto: IUpdateTaskDto = { ...data };
      this.taskService.updateTask(this.editingTask.id, dto).subscribe({
        next: () => {
          this.closeModal();
          this.loadTasks();
        },
        error: (err) => console.error('Failed to update task:', err),
      });
    } else {
      const dto: ICreateTaskDto = {
        ...data,
        organizationId: user.organizationId,
      };
      this.taskService.createTask(dto).subscribe({
        next: () => {
          this.closeModal();
          this.loadTasks();
        },
        error: (err) => console.error('Failed to create task:', err),
      });
    }
  }

  onDeleteTask(task: TaskDto): void {
    if (!confirm(`Delete "${task.title}"?`)) return;
    this.taskService.deleteTask(task.id).subscribe({
      next: () => this.loadTasks(),
      error: (err) => console.error('Failed to delete task:', err),
    });
  }

  onMoveTask(event: { task: TaskDto; newStatus: TaskStatus }): void {
    this.taskService
      .updateTask(event.task.id, { status: event.newStatus })
      .subscribe({
        next: () => this.loadTasks(),
        error: (err) => console.error('Failed to move task:', err),
      });
  }

  // ── Dark mode ─────────────────────────────────────────────────────────

  toggleDarkMode(): void {
    this.isDarkMode = !this.isDarkMode;
    document.documentElement.classList.toggle('dark', this.isDarkMode);
    localStorage.setItem('theme', this.isDarkMode ? 'dark' : 'light');
  }

  private initDarkMode(): void {
    const stored = localStorage.getItem('theme');
    this.isDarkMode =
      stored === 'dark' ||
      (!stored &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', this.isDarkMode);
  }
}
