import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  CdkDragDrop,
  CdkDrag,
  CdkDropList,
  CdkDragPlaceholder,
} from '@angular/cdk/drag-drop';
import { TaskCardComponent } from '../task-card/task-card.component';
import { TaskDto, TaskStatus } from '@secure/data';

@Component({
  selector: 'app-task-board',
  standalone: true,
  imports: [CommonModule, CdkDropList, CdkDrag, CdkDragPlaceholder, TaskCardComponent],
  template: `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      @for (column of columns; track column.status) {
      <div class="flex flex-col">
        <!-- Column header -->
        <div class="flex items-center gap-2 mb-4">
          <div
            class="w-3 h-3 rounded-full"
            [style.background-color]="column.color"
          ></div>
          <h3 class="font-semibold text-foreground">{{ column.label }}</h3>
          <span
            class="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full"
          >
            {{ getTasksForStatus(column.status).length }}
          </span>
        </div>

        <!-- Drop zone -->
        <div
          cdkDropList
          [cdkDropListData]="column.status"
          (cdkDropListDropped)="onDrop($event)"
          [cdkDropListConnectedTo]="dropListIds"
          [id]="'column-' + column.status"
          class="flex-1 space-y-3 min-h-[200px] p-3 rounded-xl border-2 border-dashed border-border bg-muted/20 transition-colors"
        >
          @for (task of getTasksForStatus(column.status); track task.id) {
          <div cdkDrag [cdkDragData]="task">
            <app-task-card
              [task]="task"
              [canEdit]="canEdit"
              (edit)="taskEdit.emit(task)"
              (delete)="taskDelete.emit(task)"
            />
            <!-- Drag placeholder -->
            <div
              *cdkDragPlaceholder
              class="bg-primary/10 border-2 border-dashed border-primary/30 rounded-lg h-24"
            ></div>
          </div>
          } @empty {
          <div
            class="flex flex-col items-center justify-center py-8 text-muted-foreground"
          >
            <svg
              class="w-10 h-10 mb-2 opacity-40"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.5"
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              />
            </svg>
            <p class="text-sm">No tasks</p>
          </div>
          }
        </div>
      </div>
      }
    </div>
  `,
})
export class TaskBoardComponent {
  @Input() tasks: TaskDto[] = [];
  @Input() canEdit = false;
  @Output() taskEdit = new EventEmitter<TaskDto>();
  @Output() taskDelete = new EventEmitter<TaskDto>();
  @Output() taskMove = new EventEmitter<{
    task: TaskDto;
    newStatus: TaskStatus;
  }>();

  readonly columns = [
    { status: TaskStatus.Todo, label: 'Todo', color: 'hsl(221, 83%, 53%)' },
    {
      status: TaskStatus.InProgress,
      label: 'In Progress',
      color: 'hsl(38, 92%, 50%)',
    },
    { status: TaskStatus.Done, label: 'Done', color: 'hsl(142, 71%, 45%)' },
  ];

  readonly dropListIds = [
    'column-todo',
    'column-in_progress',
    'column-done',
  ];

  getTasksForStatus(status: TaskStatus): TaskDto[] {
    return this.tasks.filter((t) => t.status === status);
  }

  onDrop(event: CdkDragDrop<TaskStatus>): void {
    if (event.previousContainer === event.container) return;
    const task = event.item.data as TaskDto;
    const newStatus = event.container.data;
    this.taskMove.emit({ task, newStatus });
  }
}
