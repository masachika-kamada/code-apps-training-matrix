import { Zenn_employeesService } from '../generated/services/Zenn_employeesService';
import { Zenn_trainingsService } from '../generated/services/Zenn_trainingsService';
import { Zenn_enrollmentsService } from '../generated/services/Zenn_enrollmentsService';
import type { Zenn_trainingszenn_category } from '../generated/models/Zenn_trainingsModel';
import type { Zenn_enrollmentszenn_status } from '../generated/models/Zenn_enrollmentsModel';
import type {
  EmployeeRecord,
  TrainingRecord,
  EnrollmentRecord,
} from '../types/training';

export interface WorkspaceData {
  employees: EmployeeRecord[];
  trainings: TrainingRecord[];
  enrollments: EnrollmentRecord[];
}

export interface UpsertEnrollmentInput {
  employee: EmployeeRecord;
  training: TrainingRecord;
  existing?: EnrollmentRecord;
  status: number;
  completedOn?: string;
  note?: string;
}

export interface CreateTrainingInput {
  name: string;
  category: number;
  isRequired: boolean;
  dueDate?: string;
  durationMin?: number;
}

function getErrorMessage(err: unknown): string {
  if (!err) return '不明なエラーが発生しました';
  if (typeof err === 'string') return err;
  if (typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return 'Dataverse の処理中にエラーが発生しました';
}

export async function loadWorkspaceData(): Promise<WorkspaceData> {
  const [empRes, trnRes, enrRes] = await Promise.all([
    Zenn_employeesService.getAll({
      select: [
        'zenn_employeeid',
        'zenn_name',
        'zenn_department',
        'zenn_role',
        'zenn_email',
        'statecode',
      ],
      filter: 'statecode eq 0',
      orderBy: ['zenn_department asc', 'zenn_name asc'],
      top: 500,
    }),
    Zenn_trainingsService.getAll({
      select: [
        'zenn_trainingid',
        'zenn_name',
        'zenn_category',
        'zenn_isrequired',
        'zenn_duedate',
        'zenn_durationmin',
        'statecode',
      ],
      filter: 'statecode eq 0',
      orderBy: ['zenn_isrequired desc', 'zenn_duedate asc', 'zenn_name asc'],
      top: 200,
    }),
    Zenn_enrollmentsService.getAll({
      select: [
        'zenn_enrollmentid',
        'zenn_name',
        'zenn_status',
        'zenn_completedon',
        'zenn_note',
        '_zenn_employeeid_value',
        '_zenn_trainingid_value',
        'statecode',
        'modifiedon',
      ],
      filter: 'statecode eq 0',
      top: 2000,
    }),
  ]);

  if (empRes.error) {
    throw new Error(`社員テーブルの取得に失敗しました: ${getErrorMessage(empRes.error)}`);
  }
  if (trnRes.error) {
    throw new Error(`研修テーブルの取得に失敗しました: ${getErrorMessage(trnRes.error)}`);
  }
  if (enrRes.error) {
    throw new Error(`受講記録テーブルの取得に失敗しました: ${getErrorMessage(enrRes.error)}`);
  }

  return {
    employees: empRes.data ?? [],
    trainings: trnRes.data ?? [],
    enrollments: enrRes.data ?? [],
  };
}

export async function upsertEnrollment(
  input: UpsertEnrollmentInput
): Promise<{ mode: 'created' | 'updated'; record?: EnrollmentRecord }> {
  const statusVal = input.status as Zenn_enrollmentszenn_status;
  const trimmedNote = (input.note ?? '').trim();
  const cleanDate = (input.completedOn ?? '').trim() || undefined;

  if (input.existing) {
    const patch: Record<string, unknown> = {
      zenn_status: statusVal,
      zenn_note: trimmedNote,
      zenn_completedon: cleanDate ?? null,
    };
    const res = await Zenn_enrollmentsService.update(
      input.existing.zenn_enrollmentid,
      patch as Partial<Omit<EnrollmentRecord, 'zenn_enrollmentid'>>
    );
    if (res.error) {
      throw new Error(`受講記録の更新に失敗しました: ${getErrorMessage(res.error)}`);
    }
    return { mode: 'updated', record: res.data };
  }

  const createPayload = {
    statecode: 0 as const,
    zenn_name: `${input.employee.zenn_name} - ${input.training.zenn_name}`,
    'zenn_EmployeeId@odata.bind': `/zenn_employees(${input.employee.zenn_employeeid})`,
    'zenn_TrainingId@odata.bind': `/zenn_trainings(${input.training.zenn_trainingid})`,
    zenn_status: statusVal,
    ...(cleanDate ? { zenn_completedon: cleanDate } : {}),
    ...(trimmedNote ? { zenn_note: trimmedNote } : {}),
  };

  const res = await Zenn_enrollmentsService.create(createPayload);
  if (res.error) {
    throw new Error(`受講記録の作成に失敗しました: ${getErrorMessage(res.error)}`);
  }
  return { mode: 'created', record: res.data };
}

export async function removeEnrollment(enrollmentId: string): Promise<void> {
  const res = await Zenn_enrollmentsService.delete(enrollmentId);
  if (res.error) {
    throw new Error(`受講記録の削除に失敗しました: ${getErrorMessage(res.error)}`);
  }
}

export async function createTraining(
  input: CreateTrainingInput
): Promise<TrainingRecord | undefined> {
  const payload = {
    statecode: 0 as const,
    zenn_name: input.name.trim(),
    zenn_category: input.category as Zenn_trainingszenn_category,
    zenn_isrequired: input.isRequired,
    ...(input.dueDate ? { zenn_duedate: input.dueDate } : {}),
    ...(input.durationMin ? { zenn_durationmin: input.durationMin } : {}),
  };

  const res = await Zenn_trainingsService.create(payload);
  if (res.error) {
    throw new Error(`研修の作成に失敗しました: ${getErrorMessage(res.error)}`);
  }
  return res.data;
}
