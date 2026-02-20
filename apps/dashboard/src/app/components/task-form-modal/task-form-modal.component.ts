import { Component, Input, Output, EventEmitter, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { TaskDto, TaskStatus, TaskCategory } from '@secure/data';

@Component({
  selector: 'app-task-form-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <!-- Overlay -->
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        class="absolute inset-0 bg-black/50 backdrop-blur-sm"
        (click)="close.emit()"
      ></div>

      <!-- Modal body -->
      <div
        class="relative bg-card border border-border rounded-xl shadow-xl w-full max-w-lg p-6 z-10 animate-in"
      >
        <div class="flex items-center justify-between mb-6">
          <h2 class="text-lg font-semibold text-foreground">
            {{ task ? 'Edit Task' : 'Create Task' }}
          </h2>
          <button
            (click)="close.emit()"
            class="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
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
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-4">
          <!-- Title -->
          <div class="space-y-2">
            <label class="block text-sm font-medium text-foreground"
              >Title</label
            >
            <input
              formControlName="title"
              placeholder="Enter task title…"
              class="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
            />
          </div>

          <!-- Description -->
          <div class="space-y-2">
            <label class="block text-sm font-medium text-foreground"
              >Description</label
            >
            <textarea
              formControlName="description"
              placeholder="Enter task description…"
              rows="3"
              class="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm resize-none"
            ></textarea>
          </div>

          <!-- Status + Category side-by-side -->
          <div class="grid grid-cols-2 gap-4">
            <div class="space-y-2">
              <label class="block text-sm font-medium text-foreground"
                >Status</label
              >
              <select
                formControlName="status"
                class="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option [value]="todoStatus">Todo</option>
                <option [value]="inProgressStatus">In Progress</option>
                <option [value]="doneStatus">Done</option>
              </select>
            </div>

            <div class="space-y-2">
              <label class="block text-sm font-medium text-foreground"
                >Category</label
              >
              <select
                formControlName="category"
                class="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option [value]="workCategory">Work</option>
                <option [value]="personalCategory">Personal</option>
              </select>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex justify-end gap-3 pt-2">
            <button
              type="button"
              (click)="close.emit()"
              class="px-4 py-2.5 rounded-lg border border-input text-foreground hover:bg-accent font-medium text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              [disabled]="form.invalid"
              class="px-4 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-sm transition-colors"
            >
              {{ task ? 'Update' : 'Create' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [
    `
      .animate-in {
        animation: modal-in 0.2s ease-out;
      }
      @keyframes modal-in {
        from {
          opacity: 0;
          transform: scale(0.95) translateY(10px);
        }
        to {
          opacity: 1;
          transform: scale(1) translateY(0);
        }
      }
    `,
  ],
})
export class TaskFormModalComponent implements OnInit {
  @Input() task: TaskDto | null = null;
  @Output() save = new EventEmitter<{
    title: string;
    description: string;
    status: TaskStatus;
    category: TaskCategory;
  }>();
  @Output() close = new EventEmitter<void>();

  private readonly fb = inject(FormBuilder);

  readonly todoStatus = TaskStatus.Todo;
  readonly inProgressStatus = TaskStatus.InProgress;
  readonly doneStatus = TaskStatus.Done;
  readonly workCategory = TaskCategory.Work;
  readonly personalCategory = TaskCategory.Personal;

  form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(1)]],
    description: [''],
    status: [TaskStatus.Todo as TaskStatus, [Validators.required]],
    category: [TaskCategory.Work as TaskCategory, [Validators.required]],
  });

  ngOnInit(): void {
    if (this.task) {
      this.form.patchValue({
        title: this.task.title,
        description: this.task.description || '',
        status: this.task.status,
        category: this.task.category,
      });
    }
  }

  onSubmit(): void {
    if (this.form.invalid) return;
    const { title, description, status, category } = this.form.value;
    this.save.emit({
      title: title!,
      description: description || '',
      status: status!,
      category: category!,
    });
  }
}
