import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';
import { DashboardComponent } from './dashboard.component';
import { AuthService } from '../../services/auth.service';
import { TaskService } from '../../services/task.service';
import {
  TaskDto,
  TaskStatus,
  TaskCategory,
  Role,
  UserDto,
} from '@secure/data';

// ── Test data ──────────────────────────────────────────────────────────────

const fakeOwner: UserDto = {
  id: 'u1',
  email: 'owner@example.com',
  role: Role.Owner,
  organizationId: 'org1',
};

const fakeTasks: TaskDto[] = [
  {
    id: 't1',
    title: 'Set up CI pipeline',
    description: 'Configure GitHub Actions',
    status: TaskStatus.Todo,
    category: TaskCategory.Work,
    ownerId: 'u1',
    organizationId: 'org1',
    createdAt: new Date('2025-06-01'),
    updatedAt: new Date('2025-06-01'),
  },
  {
    id: 't2',
    title: 'Write unit tests',
    description: 'Cover auth and task services',
    status: TaskStatus.InProgress,
    category: TaskCategory.Work,
    ownerId: 'u1',
    organizationId: 'org1',
    createdAt: new Date('2025-06-02'),
    updatedAt: new Date('2025-06-02'),
  },
  {
    id: 't3',
    title: 'Grocery shopping',
    description: 'Buy milk and bread',
    status: TaskStatus.Done,
    category: TaskCategory.Personal,
    ownerId: 'u1',
    organizationId: 'org1',
    createdAt: new Date('2025-06-03'),
    updatedAt: new Date('2025-06-03'),
  },
];

/**
 * Phase 9.2 — DashboardComponent (Tasks page) tests
 *
 * Verifies:
 *  • Tasks returned by TaskService render correctly
 *  • Status counts (Todo / In Progress / Done) update in the DOM
 *  • Applying filters changes the rendered list
 *  • Viewers cannot see the "New Task" button
 */
describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let component: DashboardComponent;

  /** Mock window.matchMedia — not available in JSDOM/happy-dom */
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  /**
   * Sets up TestBed and creates the component.
   *
   * We spy on `TaskService.loadTasks()` to return a controlled observable
   * synchronously, which avoids the ExpressionChangedAfterItHasBeenCheckedError
   * that occurs with the HTTP → detectChanges → flush → detectChanges pattern.
   */
  function setup(options: {
    tasks?: TaskDto[];
    user?: UserDto;
  } = {}): void {
    const tasks = options.tasks ?? fakeTasks;
    const user = options.user ?? fakeOwner;

    localStorage.clear();
    localStorage.setItem('jwt_token', 'test.jwt.token');

    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).overrideComponent(DashboardComponent, {
      set: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });

    // Pre-set authenticated user
    const authService = TestBed.inject(AuthService);
    (authService as any).currentUserSubject.next(user);

    // Spy on loadTasks to return our controlled data synchronously
    const taskService = TestBed.inject(TaskService);
    vi.spyOn(taskService, 'loadTasks').mockReturnValue(of(tasks));

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;

    // Single detectChanges — triggers ngOnInit → loadTasks() (mocked, sync)
    fixture.detectChanges();
  }

  afterEach(() => {
    localStorage.clear();
  });

  // ── Basic rendering ─────────────────────────────────────────────────

  describe('task rendering', () => {
    it('should store loaded tasks on the component', () => {
      setup();
      expect(component.tasks.length).toBe(3);
    });

    it('should display the correct "Task Manager" heading', () => {
      setup();
      const heading = (fixture.nativeElement as HTMLElement).querySelector('h1');
      expect(heading?.textContent).toContain('Task Manager');
    });

    it('should pass tasks through to filteredTasks when no filter is applied', () => {
      setup();
      expect(component.filteredTasks.length).toBe(3);
    });

    it('should call TaskService.loadTasks on init', () => {
      setup();
      const taskService = TestBed.inject(TaskService);
      expect(taskService.loadTasks).toHaveBeenCalled();
    });
  });

  // ── Status counts ───────────────────────────────────────────────────

  describe('status counts', () => {
    it('should compute todoCount correctly', () => {
      setup();
      expect(component.todoCount).toBe(1);
    });

    it('should compute inProgressCount correctly', () => {
      setup();
      expect(component.inProgressCount).toBe(1);
    });

    it('should compute doneCount correctly', () => {
      setup();
      expect(component.doneCount).toBe(1);
    });

    it('should render status counts in the DOM', () => {
      setup();
      const el = fixture.nativeElement as HTMLElement;
      const boldNumbers = el.querySelectorAll('.text-2xl.font-bold');
      const texts = Array.from(boldNumbers).map((n) => n.textContent?.trim());
      // Each status has exactly 1 task → three "1" values
      expect(texts).toEqual(['1', '1', '1']);
    });
  });

  // ── Filtering ───────────────────────────────────────────────────────

  describe('filtering', () => {
    it('should filter by status', () => {
      setup();

      component.onFiltersChange({
        search: '',
        category: 'all',
        status: TaskStatus.Todo,
      });

      expect(component.filteredTasks.length).toBe(1);
      expect(component.filteredTasks[0].title).toBe('Set up CI pipeline');
    });

    it('should filter by category', () => {
      setup();

      component.onFiltersChange({
        search: '',
        category: TaskCategory.Personal,
        status: 'all',
      });

      expect(component.filteredTasks.length).toBe(1);
      expect(component.filteredTasks[0].title).toBe('Grocery shopping');
    });

    it('should filter by search text (case-insensitive)', () => {
      setup();

      component.onFiltersChange({
        search: 'unit',
        category: 'all',
        status: 'all',
      });

      expect(component.filteredTasks.length).toBe(1);
      expect(component.filteredTasks[0].title).toBe('Write unit tests');
    });

    it('should combine multiple filters', () => {
      setup();

      component.onFiltersChange({
        search: 'ci',
        category: TaskCategory.Work,
        status: TaskStatus.Todo,
      });

      expect(component.filteredTasks.length).toBe(1);
      expect(component.filteredTasks[0].id).toBe('t1');
    });

    it('should return no tasks when filters match nothing', () => {
      setup();

      component.onFiltersChange({
        search: 'nonexistent',
        category: 'all',
        status: 'all',
      });

      expect(component.filteredTasks.length).toBe(0);
    });
  });

  // ── RBAC — create button visibility ─────────────────────────────────

  describe('canCreateTask (RBAC)', () => {
    it('should allow task creation for Owner role', () => {
      setup();
      expect(component.canCreateTask).toBe(true);
    });

    it('should allow task creation for Admin role', () => {
      setup({ user: { ...fakeOwner, role: Role.Admin } });
      expect(component.canCreateTask).toBe(true);
    });

    it('should NOT allow task creation for Viewer role', () => {
      setup({ user: { ...fakeOwner, role: Role.Viewer } });
      expect(component.canCreateTask).toBe(false);
    });

    it('should render the "New Task" button for Owner', () => {
      setup();
      const el = fixture.nativeElement as HTMLElement;
      const allButtons = Array.from(el.querySelectorAll('button'));
      const newTaskBtn = allButtons.find((b) =>
        b.textContent?.includes('New Task')
      );
      expect(newTaskBtn).toBeTruthy();
    });

    it('should NOT render the "New Task" button for Viewer', () => {
      setup({ user: { ...fakeOwner, role: Role.Viewer } });

      const el = fixture.nativeElement as HTMLElement;
      const allButtons = Array.from(el.querySelectorAll('button'));
      const newTaskBtn = allButtons.find((b) =>
        b.textContent?.includes('New Task')
      );
      expect(newTaskBtn).toBeFalsy();
    });
  });

  // ── Empty state ─────────────────────────────────────────────────────

  describe('empty state', () => {
    it('should handle an empty task list gracefully', () => {
      setup({ tasks: [] });
      expect(component.tasks.length).toBe(0);
      expect(component.filteredTasks.length).toBe(0);
      expect(component.todoCount).toBe(0);
      expect(component.inProgressCount).toBe(0);
      expect(component.doneCount).toBe(0);
    });
  });
});
