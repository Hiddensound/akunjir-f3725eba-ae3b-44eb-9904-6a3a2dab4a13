import { Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TaskStatus, TaskCategory } from '@secure/data';

@Component({
  selector: 'app-task-filters',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="flex flex-wrap items-center gap-3 flex-1">
      <!-- Search -->
      <div class="relative flex-1 min-w-[200px]">
        <svg
          class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          data-search-input
          type="text"
          placeholder="Search tasks… (press /)"
          [(ngModel)]="search"
          (ngModelChange)="emitFilters()"
          class="w-full pl-10 pr-3 py-2 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
        />
      </div>

      <!-- Category -->
      <select
        [(ngModel)]="category"
        (ngModelChange)="emitFilters()"
        class="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring appearance-none cursor-pointer"
      >
        <option value="all">All Categories</option>
        <option [value]="workCategory">Work</option>
        <option [value]="personalCategory">Personal</option>
      </select>

      <!-- Status -->
      <select
        [(ngModel)]="status"
        (ngModelChange)="emitFilters()"
        class="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring appearance-none cursor-pointer"
      >
        <option value="all">All Statuses</option>
        <option [value]="todoStatus">Todo</option>
        <option [value]="inProgressStatus">In Progress</option>
        <option [value]="doneStatus">Done</option>
      </select>
    </div>
  `,
})
export class TaskFiltersComponent {
  @Output() filtersChange = new EventEmitter<{
    search: string;
    category: TaskCategory | 'all';
    status: TaskStatus | 'all';
  }>();

  search = '';
  category: TaskCategory | 'all' = 'all';
  status: TaskStatus | 'all' = 'all';

  readonly workCategory = TaskCategory.Work;
  readonly personalCategory = TaskCategory.Personal;
  readonly todoStatus = TaskStatus.Todo;
  readonly inProgressStatus = TaskStatus.InProgress;
  readonly doneStatus = TaskStatus.Done;

  emitFilters(): void {
    this.filtersChange.emit({
      search: this.search,
      category: this.category,
      status: this.status,
    });
  }
}
