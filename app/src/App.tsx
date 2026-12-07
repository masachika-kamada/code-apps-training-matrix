import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APP_VERSION,
  makePairKey,
  type EmployeeRecord,
  type EnrollmentRecord,
  type NavSection,
  type SelectedCell,
  type TrainingRecord,
} from './types/training';
import {
  createTraining,
  loadWorkspaceData,
  removeEnrollment,
  upsertEnrollment,
  type CreateTrainingInput,
} from './services/trainingRepository';
import { MatrixView } from './components/MatrixView';
import { CourseSummaryView } from './components/CourseSummaryView';
import { EmployeeSummaryView } from './components/EmployeeSummaryView';
import { EnrollmentDrawer } from './components/EnrollmentDrawer';
import {
  BookIcon,
  DatabaseIcon,
  GridIcon,
  RefreshIcon,
  UsersIcon,
} from './components/Icons';

interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  matrix: {
    title: '受講マトリクス',
    subtitle: '社員 × 研修の 2 次元表から、Dataverse の中間テーブル（受講記録）を直接登録・更新します',
  },
  courses: {
    title: '研修コース別',
    subtitle: 'コースごとの完了率と未完了メンバーを確認し、新しい研修コースを追加できます',
  },
  employees: {
    title: '社員別',
    subtitle: '社員ごとの受講履歴、受講日、メモを一覧で確認・編集できます',
  },
};

function App() {
  const [section, setSection] = useState<NavSection>('matrix');
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [trainings, setTrainings] = useState<TrainingRecord[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<SelectedCell | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4000);
  }, []);

  const fetchAll = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const data = await loadWorkspaceData();
      setEmployees(data.employees);
      setTrainings(data.trainings);
      setEnrollments(data.enrollments);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'データの読み込みに失敗しました';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadWorkspaceData()
      .then((data) => {
        if (!active) return;
        setEmployees(data.employees);
        setTrainings(data.trainings);
        setEnrollments(data.enrollments);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg =
          err instanceof Error ? err.message : 'データの読み込みに失敗しました';
        setError(msg);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const enrollmentMap = useMemo(() => {
    const map = new Map<string, EnrollmentRecord>();
    for (const enr of enrollments) {
      const eid = enr._zenn_employeeid_value;
      const tid = enr._zenn_trainingid_value;
      if (eid && tid) {
        map.set(makePairKey(eid, tid), enr);
      }
    }
    return map;
  }, [enrollments]);

  const selectedKey = selectedCell
    ? makePairKey(
        selectedCell.employee.zenn_employeeid,
        selectedCell.training.zenn_trainingid
      )
    : null;

  const handleSaveEnrollment = async (payload: {
    status: number;
    completedOn?: string;
    note: string;
  }) => {
    if (!selectedCell) return;
    setSaving(true);
    try {
      const result = await upsertEnrollment({
        employee: selectedCell.employee,
        training: selectedCell.training,
        existing: selectedCell.enrollment,
        status: payload.status,
        completedOn: payload.completedOn,
        note: payload.note,
      });
      await fetchAll();
      setSelectedCell(null);
      showToast(
        'success',
        result.mode === 'created'
          ? `受講記録を作成しました（${selectedCell.employee.zenn_name} × ${selectedCell.training.zenn_name}）`
          : `受講記録を更新しました（${selectedCell.employee.zenn_name} × ${selectedCell.training.zenn_name}）`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '保存に失敗しました';
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEnrollment = async () => {
    if (!selectedCell?.enrollment) return;
    setSaving(true);
    try {
      await removeEnrollment(selectedCell.enrollment.zenn_enrollmentid);
      await fetchAll();
      setSelectedCell(null);
      showToast(
        'success',
        `受講記録を削除し、未登録に戻しました（${selectedCell.employee.zenn_name}）`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '削除に失敗しました';
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTraining = async (input: CreateTrainingInput) => {
    setSaving(true);
    try {
      await createTraining(input);
      await fetchAll();
      showToast('success', `研修「${input.name}」を追加しました`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '研修の追加に失敗しました';
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const activeMeta = SECTION_META[section];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark">TM</div>
          <div>
            <div className="brand-title">研修受講マトリクス</div>
            <div className="brand-sub">Power Apps Code App</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="メインナビゲーション">
          <button
            type="button"
            className={`nav-item ${section === 'matrix' ? 'active' : ''}`}
            onClick={() => setSection('matrix')}
          >
            <GridIcon size={16} />
            <span>受講マトリクス</span>
          </button>
          <button
            type="button"
            className={`nav-item ${section === 'courses' ? 'active' : ''}`}
            onClick={() => setSection('courses')}
          >
            <BookIcon size={16} />
            <span>研修コース別</span>
            <span className="nav-badge">{trainings.length}</span>
          </button>
          <button
            type="button"
            className={`nav-item ${section === 'employees' ? 'active' : ''}`}
            onClick={() => setSection('employees')}
          >
            <UsersIcon size={16} />
            <span>社員別</span>
            <span className="nav-badge">{employees.length}</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="ds-card">
            <div className="ds-head">
              <DatabaseIcon size={13} />
              <span>接続先 Dataverse</span>
            </div>
            <ul className="ds-list">
              <li>
                <code>zenn_employee</code> ({employees.length})
              </li>
              <li>
                <code>zenn_training</code> ({trainings.length})
              </li>
              <li>
                <code>zenn_enrollment</code> ({enrollments.length})
              </li>
            </ul>
          </div>
          <div className="version-row">
            <span>Build {APP_VERSION}</span>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="top-bar">
          <div>
            <h1 className="page-title">{activeMeta.title}</h1>
            <p className="page-subtitle">{activeMeta.subtitle}</p>
          </div>
          <div className="top-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void fetchAll()}
              disabled={loading || refreshing}
            >
              <RefreshIcon
                size={15}
                className={refreshing ? 'spin' : undefined}
              />
              <span>{refreshing ? '同期中...' : '最新に更新'}</span>
            </button>
          </div>
        </header>

        <main className="content-area">
          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void fetchAll()}
              >
                再試行
              </button>
            </div>
          )}

          {loading ? (
            <div className="loading-state">
              <div className="spinner" />
              <p>Dataverse から社員・研修・受講記録を読み込んでいます...</p>
            </div>
          ) : (
            <>
              {section === 'matrix' && (
                <MatrixView
                  employees={employees}
                  trainings={trainings}
                  enrollmentMap={enrollmentMap}
                  selectedKey={selectedKey}
                  onSelectCell={setSelectedCell}
                />
              )}
              {section === 'courses' && (
                <CourseSummaryView
                  employees={employees}
                  trainings={trainings}
                  enrollmentMap={enrollmentMap}
                  saving={saving}
                  onSelectCell={setSelectedCell}
                  onCreateTraining={handleCreateTraining}
                />
              )}
              {section === 'employees' && (
                <EmployeeSummaryView
                  employees={employees}
                  trainings={trainings}
                  enrollmentMap={enrollmentMap}
                  onSelectCell={setSelectedCell}
                />
              )}
            </>
          )}
        </main>
      </div>

      {selectedCell && (
        <EnrollmentDrawer
          key={`${selectedKey ?? 'none'}:${selectedCell.enrollment?.zenn_enrollmentid ?? 'new'}`}
          selected={selectedCell}
          saving={saving}
          onClose={() => !saving && setSelectedCell(null)}
          onSave={handleSaveEnrollment}
          onDelete={handleDeleteEnrollment}
        />
      )}

      {toast && (
        <div
          className={`toast toast-${toast.kind}`}
          role="status"
          aria-live="polite"
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default App;

