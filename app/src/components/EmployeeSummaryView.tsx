import { useState } from 'react';
import {
  EnrollmentStatus,
  formatFullDate,
  getCategoryLabel,
  getCellVisualState,
  getDepartmentLabel,
  getStatusLabel,
  isTrainingOverdue,
  makePairKey,
  type EmployeeRecord,
  type EnrollmentRecord,
  type SelectedCell,
  type TrainingRecord,
} from '../types/training';

interface EmployeeSummaryViewProps {
  employees: EmployeeRecord[];
  trainings: TrainingRecord[];
  enrollmentMap: Map<string, EnrollmentRecord>;
  onSelectCell: (cell: SelectedCell) => void;
}

export function EmployeeSummaryView({
  employees,
  trainings,
  enrollmentMap,
  onSelectCell,
}: EmployeeSummaryViewProps) {
  const [selectedEmpId, setSelectedEmpId] = useState<string>('');

  const activeEmployee =
    employees.find((e) => e.zenn_employeeid === selectedEmpId) ?? employees[0];

  return (
    <div className="split-layout">
      <section className="split-list" aria-label="社員一覧">
        <div className="split-list-head">社員一覧 ({employees.length})</div>
        <div className="split-list-body">
          {employees.map((emp) => {
            const reqTrainings = trainings.filter((t) => Boolean(t.zenn_isrequired));
            const reqDone = reqTrainings.filter((t) => {
              const enr = enrollmentMap.get(
                makePairKey(emp.zenn_employeeid, t.zenn_trainingid)
              );
              return enr?.zenn_status === EnrollmentStatus.Completed;
            }).length;
            const hasOverdue = trainings.some((t) => {
              const enr = enrollmentMap.get(
                makePairKey(emp.zenn_employeeid, t.zenn_trainingid)
              );
              return isTrainingOverdue(t, enr);
            });
            const isSelected = activeEmployee?.zenn_employeeid === emp.zenn_employeeid;

            return (
              <button
                key={emp.zenn_employeeid}
                type="button"
                className={`emp-list-item ${isSelected ? 'active' : ''}`}
                onClick={() => setSelectedEmpId(emp.zenn_employeeid)}
              >
                <div className="emp-list-top">
                  <span className="emp-name">{emp.zenn_name}</span>
                  {hasOverdue && <span className="overdue-badge">期限超過</span>}
                </div>
                <div className="emp-list-bottom">
                  <span>
                    {getDepartmentLabel(emp.zenn_department)}
                    {emp.zenn_role ? ` ・ ${emp.zenn_role}` : ''}
                  </span>
                  <span className="emp-count">
                    必須 {reqDone}/{reqTrainings.length}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="split-detail" aria-label="社員別の受講詳細">
        {activeEmployee ? (
          <>
            <header className="detail-head">
              <div>
                <h2 className="detail-name">{activeEmployee.zenn_name}</h2>
                <p className="detail-sub">
                  {getDepartmentLabel(activeEmployee.zenn_department)}
                  {activeEmployee.zenn_role ? ` / ${activeEmployee.zenn_role}` : ''}
                  {activeEmployee.zenn_email ? ` ・ ${activeEmployee.zenn_email}` : ''}
                </p>
              </div>
            </header>

            <div className="detail-table-wrap">
              <table className="detail-table">
                <thead>
                  <tr>
                    <th>研修名</th>
                    <th>区分</th>
                    <th>受講期限</th>
                    <th>状態</th>
                    <th>受講日</th>
                    <th>メモ</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {trainings.map((trn) => {
                    const enr = enrollmentMap.get(
                      makePairKey(activeEmployee.zenn_employeeid, trn.zenn_trainingid)
                    );
                    const state = getCellVisualState(trn, enr);
                    return (
                      <tr key={trn.zenn_trainingid}>
                        <td>
                          <div className="detail-trn-name">{trn.zenn_name}</div>
                          <div className="meta-muted">
                            {getCategoryLabel(trn.zenn_category)}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`req-pill ${trn.zenn_isrequired ? 'req-pill-required' : 'req-pill-optional'}`}
                          >
                            {trn.zenn_isrequired ? '必須' : '任意'}
                          </span>
                        </td>
                        <td className="tabular">
                          {formatFullDate(trn.zenn_duedate)}
                        </td>
                        <td>
                          <span className={`inline-pill pill-${state}`}>
                            {state === 'overdue'
                              ? '期限超過'
                              : enr
                                ? getStatusLabel(enr.zenn_status)
                                : '未登録'}
                          </span>
                        </td>
                        <td className="tabular">
                          {formatFullDate(enr?.zenn_completedon)}
                        </td>
                        <td className="note-cell">{enr?.zenn_note || '—'}</td>
                        <td className="action-cell">
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() =>
                              onSelectCell({
                                employee: activeEmployee,
                                training: trn,
                                enrollment: enr,
                              })
                            }
                          >
                            {enr ? '編集' : '登録'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="empty-table-cell">社員データがありません。</div>
        )}
      </section>
    </div>
  );
}
