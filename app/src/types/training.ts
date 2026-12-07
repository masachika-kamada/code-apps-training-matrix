import {
  Zenn_employeeszenn_department,
  type Zenn_employees,
} from '../generated/models/Zenn_employeesModel';
import {
  Zenn_trainingszenn_category,
  type Zenn_trainings,
} from '../generated/models/Zenn_trainingsModel';
import {
  Zenn_enrollmentszenn_status,
  type Zenn_enrollments,
} from '../generated/models/Zenn_enrollmentsModel';

export const APP_VERSION = 'v1.0.1';

export const EnrollmentStatus = {
  NotStarted: 314150300,
  InProgress: 314150301,
  Completed: 314150302,
} as const;

export type EnrollmentStatusCode =
  (typeof EnrollmentStatus)[keyof typeof EnrollmentStatus];

export const DepartmentCode = {
  Engineering: 314150100,
  Sales: 314150101,
  Support: 314150102,
  Corporate: 314150103,
} as const;

export const CategoryCode = {
  Security: 314150200,
  Compliance: 314150201,
  CloudTech: 314150202,
  Management: 314150203,
} as const;

export const DEPARTMENT_OPTIONS = Object.entries(
  Zenn_employeeszenn_department
).map(([value, label]) => ({
  value: Number(value),
  label,
}));

export const CATEGORY_OPTIONS = Object.entries(
  Zenn_trainingszenn_category
).map(([value, label]) => ({
  value: Number(value),
  label,
}));

export const STATUS_OPTIONS = Object.entries(Zenn_enrollmentszenn_status).map(
  ([value, label]) => ({
    value: Number(value) as EnrollmentStatusCode,
    label,
  })
);

export type EmployeeRecord = Zenn_employees;
export type TrainingRecord = Zenn_trainings;
export type EnrollmentRecord = Zenn_enrollments;

export type CellVisualState =
  | 'completed'
  | 'in_progress'
  | 'not_started'
  | 'overdue'
  | 'unregistered';

export type NavSection = 'matrix' | 'courses' | 'employees';

export interface SelectedCell {
  employee: EmployeeRecord;
  training: TrainingRecord;
  enrollment?: EnrollmentRecord;
}

export function getDepartmentLabel(code?: number): string {
  if (code === undefined) return '未設定';
  return (
    Zenn_employeeszenn_department[
      code as keyof typeof Zenn_employeeszenn_department
    ] ?? '不明'
  );
}

export function getCategoryLabel(code?: number): string {
  if (code === undefined) return '未設定';
  return (
    Zenn_trainingszenn_category[
      code as keyof typeof Zenn_trainingszenn_category
    ] ?? '不明'
  );
}

export function getStatusLabel(code?: number): string {
  if (code === undefined) return '未登録';
  return (
    Zenn_enrollmentszenn_status[
      code as keyof typeof Zenn_enrollmentszenn_status
    ] ?? '不明'
  );
}

export function toIsoDate(value?: string): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(value?: string): string {
  const iso = toIsoDate(value);
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function formatFullDate(value?: string): string {
  const iso = toIsoDate(value);
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[0]}/${parts[1]}/${parts[2]}`;
}

export function isTrainingOverdue(
  training: TrainingRecord,
  enrollment?: EnrollmentRecord
): boolean {
  const due = toIsoDate(training.zenn_duedate);
  if (!due) return false;
  if (enrollment?.zenn_status === EnrollmentStatus.Completed) return false;
  return due < todayIsoDate();
}

export function getCellVisualState(
  training: TrainingRecord,
  enrollment?: EnrollmentRecord
): CellVisualState {
  if (enrollment?.zenn_status === EnrollmentStatus.Completed) {
    return 'completed';
  }
  if (isTrainingOverdue(training, enrollment)) {
    return 'overdue';
  }
  if (!enrollment) {
    return 'unregistered';
  }
  if (enrollment.zenn_status === EnrollmentStatus.InProgress) {
    return 'in_progress';
  }
  return 'not_started';
}

export function makePairKey(employeeId: string, trainingId: string): string {
  return `${employeeId.toLowerCase()}::${trainingId.toLowerCase()}`;
}
