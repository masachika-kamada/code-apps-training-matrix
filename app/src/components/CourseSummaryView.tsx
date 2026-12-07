import { useState } from 'react';
import {
  CATEGORY_OPTIONS,
  CategoryCode,
  EnrollmentStatus,
  formatFullDate,
  getCategoryLabel,
  getDepartmentLabel,
  isTrainingOverdue,
  makePairKey,
  type EmployeeRecord,
  type EnrollmentRecord,
  type SelectedCell,
  type TrainingRecord,
} from '../types/training';
import type { CreateTrainingInput } from '../services/trainingRepository';
import { PlusIcon } from './Icons';

interface CourseSummaryViewProps {
  employees: EmployeeRecord[];
  trainings: TrainingRecord[];
  enrollmentMap: Map<string, EnrollmentRecord>;
  saving: boolean;
  onSelectCell: (cell: SelectedCell) => void;
  onCreateTraining: (input: CreateTrainingInput) => Promise<void>;
}

export function CourseSummaryView({
  employees,
  trainings,
  enrollmentMap,
  saving,
  onSelectCell,
  onCreateTraining,
}: CourseSummaryViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<number>(CategoryCode.Security);
  const [isRequired, setIsRequired] = useState(true);
  const [dueDate, setDueDate] = useState('');
  const [durationMin, setDurationMin] = useState('45');

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateTraining({
      name: name.trim(),
      category,
      isRequired,
      dueDate: dueDate || undefined,
      durationMin: durationMin ? Number(durationMin) : undefined,
    });
    setName('');
    setDueDate('');
    setDurationMin('45');
    setShowAddForm(false);
  };

  return (
    <div className="view-stack">
      <div className="section-bar">
        <div>
          <h2 className="section-title">研修コース別の進捗</h2>
          <p className="section-desc">
            未完了者の名前をクリックすると、そのまま受講記録の編集ドロワーが開きます。
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setShowAddForm((prev) => !prev)}
        >
          <PlusIcon size={15} />
          <span>研修を追加</span>
        </button>
      </div>

      {showAddForm && (
        <form className="inline-card-form" onSubmit={handleAddSubmit}>
          <div className="inline-form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="new-trn-name">
                研修名
              </label>
              <input
                id="new-trn-name"
                type="text"
                className="text-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例：データモデリング実践講座"
                required
                disabled={saving}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="new-trn-cat">
                カテゴリ
              </label>
              <select
                id="new-trn-cat"
                className="select-input"
                value={category}
                onChange={(e) => setCategory(Number(e.target.value))}
                disabled={saving}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="new-trn-due">
                受講期限
              </label>
              <input
                id="new-trn-due"
                type="date"
                className="text-input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="new-trn-dur">
                所要時間 (分)
              </label>
              <input
                id="new-trn-dur"
                type="number"
                min={5}
                max={480}
                className="text-input"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                disabled={saving}
              />
            </div>
          </div>

          <div className="inline-form-footer">
            <label className="checkbox-toggle">
              <input
                type="checkbox"
                checked={isRequired}
                onChange={(e) => setIsRequired(e.target.checked)}
                disabled={saving}
              />
              <span>必須研修にする</span>
            </label>
            <div className="drawer-footer-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowAddForm(false)}
                disabled={saving}
              >
                キャンセル
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? '追加中...' : 'Dataverse に追加'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="course-list">
        {trainings.map((trn) => {
          let completed = 0;
          let inProgress = 0;
          let notStarted = 0;
          let unregistered = 0;
          const pendingEmployees: Array<{
            employee: EmployeeRecord;
            enrollment?: EnrollmentRecord;
            overdue: boolean;
          }> = [];

          for (const emp of employees) {
            const enr = enrollmentMap.get(
              makePairKey(emp.zenn_employeeid, trn.zenn_trainingid)
            );
            if (enr?.zenn_status === EnrollmentStatus.Completed) {
              completed += 1;
            } else {
              if (!enr) unregistered += 1;
              else if (enr.zenn_status === EnrollmentStatus.InProgress) inProgress += 1;
              else notStarted += 1;

              pendingEmployees.push({
                employee: emp,
                enrollment: enr,
                overdue: isTrainingOverdue(trn, enr),
              });
            }
          }

          const total = employees.length;
          const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

          return (
            <article key={trn.zenn_trainingid} className="course-card">
              <div className="course-card-head">
                <div>
                  <div className="course-badges">
                    <span
                      className={`req-pill ${trn.zenn_isrequired ? 'req-pill-required' : 'req-pill-optional'}`}
                    >
                      {trn.zenn_isrequired ? '必須' : '任意'}
                    </span>
                    <span className="dept-tag">
                      {getCategoryLabel(trn.zenn_category)}
                    </span>
                    {trn.zenn_durationmin && (
                      <span className="meta-muted">{trn.zenn_durationmin} 分</span>
                    )}
                    {trn.zenn_duedate && (
                      <span className="meta-muted">
                        期限：{formatFullDate(trn.zenn_duedate)}
                      </span>
                    )}
                  </div>
                  <h3 className="course-title">{trn.zenn_name}</h3>
                </div>
                <div className="course-pct-block">
                  <span className="course-pct">{pct}%</span>
                  <span className="meta-muted">
                    {completed} / {total} 名完了
                  </span>
                </div>
              </div>

              <div className="progress-track">
                <div
                  className="progress-fill progress-fill-ok"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="course-breakdown">
                <span>完了 {completed}</span>
                <span>受講中 {inProgress}</span>
                <span>未受講 {notStarted}</span>
                <span>未登録 {unregistered}</span>
              </div>

              <div className="pending-block">
                <div className="pending-label">
                  未完了メンバー ({pendingEmployees.length})
                </div>
                {pendingEmployees.length === 0 ? (
                  <div className="all-done-text">全員が完了しています。</div>
                ) : (
                  <div className="chip-list">
                    {pendingEmployees.map(({ employee, enrollment, overdue }) => (
                      <button
                        key={employee.zenn_employeeid}
                        type="button"
                        className={`person-chip ${overdue ? 'person-chip-overdue' : ''}`}
                        onClick={() =>
                          onSelectCell({
                            employee,
                            training: trn,
                            enrollment,
                          })
                        }
                      >
                        <span>{employee.zenn_name}</span>
                        <span className="chip-sub">
                          {getDepartmentLabel(employee.zenn_department)}
                          {' ・ '}
                          {overdue
                            ? '期限超過'
                            : enrollment
                              ? enrollment.zenn_status ===
                                EnrollmentStatus.InProgress
                                ? '受講中'
                                : '未受講'
                              : '未登録'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
