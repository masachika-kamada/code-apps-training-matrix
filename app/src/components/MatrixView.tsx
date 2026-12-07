import { useMemo, useState } from 'react';
import {
  DEPARTMENT_OPTIONS,
  EnrollmentStatus,
  formatShortDate,
  getCellVisualState,
  getDepartmentLabel,
  isTrainingOverdue,
  makePairKey,
  type EmployeeRecord,
  type EnrollmentRecord,
  type SelectedCell,
  type TrainingRecord,
} from '../types/training';
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  PlusIcon,
  SearchIcon,
} from './Icons';

interface MatrixViewProps {
  employees: EmployeeRecord[];
  trainings: TrainingRecord[];
  enrollmentMap: Map<string, EnrollmentRecord>;
  selectedKey: string | null;
  onSelectCell: (cell: SelectedCell) => void;
}

type StatusFilter = 'all' | 'incomplete' | 'overdue';

export function MatrixView({
  employees,
  trainings,
  enrollmentMap,
  selectedKey,
  onSelectCell,
}: MatrixViewProps) {
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [requiredOnly, setRequiredOnly] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');

  const visibleTrainings = useMemo(() => {
    return requiredOnly ? trainings.filter((t) => Boolean(t.zenn_isrequired)) : trainings;
  }, [trainings, requiredOnly]);

  const visibleEmployees = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((emp) => {
      if (
        departmentFilter !== 'all' &&
        String(emp.zenn_department) !== departmentFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${emp.zenn_name} ${emp.zenn_role ?? ''} ${getDepartmentLabel(emp.zenn_department)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter === 'incomplete') {
        return visibleTrainings.some((t) => {
          const enr = enrollmentMap.get(makePairKey(emp.zenn_employeeid, t.zenn_trainingid));
          return enr?.zenn_status !== EnrollmentStatus.Completed;
        });
      }
      if (statusFilter === 'overdue') {
        return visibleTrainings.some((t) => {
          const enr = enrollmentMap.get(makePairKey(emp.zenn_employeeid, t.zenn_trainingid));
          return isTrainingOverdue(t, enr);
        });
      }
      return true;
    });
  }, [employees, departmentFilter, query, statusFilter, visibleTrainings, enrollmentMap]);

  const metrics = useMemo(() => {
    const requiredTrainings = trainings.filter((t) => Boolean(t.zenn_isrequired));
    const totalRequiredCells = employees.length * requiredTrainings.length;
    let requiredCompleted = 0;
    let overdueCount = 0;
    let inProgressCount = 0;
    let unregisteredCount = 0;

    for (const emp of employees) {
      for (const trn of trainings) {
        const enr = enrollmentMap.get(makePairKey(emp.zenn_employeeid, trn.zenn_trainingid));
        if (trn.zenn_isrequired && enr?.zenn_status === EnrollmentStatus.Completed) {
          requiredCompleted += 1;
        }
        if (isTrainingOverdue(trn, enr)) {
          overdueCount += 1;
        }
        if (!enr) {
          unregisteredCount += 1;
        } else if (enr.zenn_status === EnrollmentStatus.InProgress) {
          inProgressCount += 1;
        }
      }
    }

    const requiredRate =
      totalRequiredCells > 0
        ? Math.round((requiredCompleted / totalRequiredCells) * 100)
        : 0;

    return {
      requiredRate,
      requiredCompleted,
      totalRequiredCells,
      overdueCount,
      inProgressCount,
      unregisteredCount,
      totalCells: employees.length * trainings.length,
    };
  }, [employees, trainings, enrollmentMap]);

  const columnStats = useMemo(() => {
    const map = new Map<string, { completed: number; total: number; pct: number }>();
    for (const trn of visibleTrainings) {
      let completed = 0;
      for (const emp of visibleEmployees) {
        const enr = enrollmentMap.get(makePairKey(emp.zenn_employeeid, trn.zenn_trainingid));
        if (enr?.zenn_status === EnrollmentStatus.Completed) completed += 1;
      }
      const total = visibleEmployees.length;
      map.set(trn.zenn_trainingid, {
        completed,
        total,
        pct: total > 0 ? Math.round((completed / total) * 100) : 0,
      });
    }
    return map;
  }, [visibleTrainings, visibleEmployees, enrollmentMap]);

  return (
    <div className="view-stack">
      <section className="kpi-strip" aria-label="受講状況サマリー">
        <div className="kpi-card">
          <div className="kpi-label">必須研修の完了率</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{metrics.requiredRate}%</span>
            <span className="kpi-sub">
              {metrics.requiredCompleted} / {metrics.totalRequiredCells} 件
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill progress-fill-ok"
              style={{ width: `${metrics.requiredRate}%` }}
            />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">期限超過（未完了）</div>
          <div className="kpi-value-row">
            <span
              className={`kpi-value ${metrics.overdueCount > 0 ? 'text-danger' : ''}`}
            >
              {metrics.overdueCount}
            </span>
            <span className="kpi-sub">件</span>
          </div>
          <div className="kpi-hint">受講期限を過ぎた未完了マス</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">受講中</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{metrics.inProgressCount}</span>
            <span className="kpi-sub">件</span>
          </div>
          <div className="kpi-hint">中間テーブルの状態が「受講中」</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">未登録マス（行なし）</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{metrics.unregisteredCount}</span>
            <span className="kpi-sub">/ {metrics.totalCells} マス</span>
          </div>
          <div className="kpi-hint">クリックして受講記録を新規作成</div>
        </div>
      </section>

      <section className="toolbar" aria-label="フィルター">
        <div className="toolbar-group">
          <label className="search-field">
            <SearchIcon size={15} className="search-icon" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="氏名・職種で検索..."
              aria-label="氏名・職種で検索"
            />
          </label>

          <select
            className="select-input"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="部署で絞り込み"
          >
            <option value="all">すべての部署</option>
            {DEPARTMENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="segmented" role="group" aria-label="状態で絞り込み">
            <button
              type="button"
              className={statusFilter === 'all' ? 'active' : ''}
              onClick={() => setStatusFilter('all')}
            >
              すべて
            </button>
            <button
              type="button"
              className={statusFilter === 'incomplete' ? 'active' : ''}
              onClick={() => setStatusFilter('incomplete')}
            >
              未完了あり
            </button>
            <button
              type="button"
              className={statusFilter === 'overdue' ? 'active' : ''}
              onClick={() => setStatusFilter('overdue')}
            >
              期限超過あり
            </button>
          </div>
        </div>

        <label className="checkbox-toggle">
          <input
            type="checkbox"
            checked={requiredOnly}
            onChange={(e) => setRequiredOnly(e.target.checked)}
          />
          <span>必須研修のみ表示</span>
        </label>
      </section>

      <section className="matrix-shell">
        <div className="matrix-scroll">
          <table className="matrix-table">
            <thead>
              <tr>
                <th className="sticky-col corner-cell">
                  <div className="corner-title">社員 ({visibleEmployees.length})</div>
                  <div className="corner-sub">セルをクリックして記録を更新</div>
                </th>
                {visibleTrainings.map((trn) => {
                  const stat = columnStats.get(trn.zenn_trainingid);
                  return (
                    <th key={trn.zenn_trainingid} className="training-col-head">
                      <div className="trn-head-top">
                        <span
                          className={`req-pill ${trn.zenn_isrequired ? 'req-pill-required' : 'req-pill-optional'}`}
                        >
                          {trn.zenn_isrequired ? '必須' : '任意'}
                        </span>
                        {trn.zenn_duedate && (
                          <span className="due-text">
                            期限 {formatShortDate(trn.zenn_duedate)}
                          </span>
                        )}
                      </div>
                      <div className="trn-head-name" title={trn.zenn_name}>
                        {trn.zenn_name}
                      </div>
                      <div className="trn-head-bar">
                        <div className="progress-track progress-track-xs">
                          <div
                            className="progress-fill progress-fill-ok"
                            style={{ width: `${stat?.pct ?? 0}%` }}
                          />
                        </div>
                        <span className="trn-head-pct">
                          {stat?.completed ?? 0}/{stat?.total ?? 0}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleEmployees.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleTrainings.length + 1}
                    className="empty-table-cell"
                  >
                    条件に一致する社員はいません。
                  </td>
                </tr>
              ) : (
                visibleEmployees.map((emp) => {
                  const completedVisible = visibleTrainings.filter((t) => {
                    const enr = enrollmentMap.get(
                      makePairKey(emp.zenn_employeeid, t.zenn_trainingid)
                    );
                    return enr?.zenn_status === EnrollmentStatus.Completed;
                  }).length;

                  return (
                    <tr key={emp.zenn_employeeid}>
                      <th className="sticky-col emp-row-head">
                        <div className="emp-row-main">
                          <span className="emp-name">{emp.zenn_name}</span>
                          <span className="emp-count">
                            {completedVisible}/{visibleTrainings.length}
                          </span>
                        </div>
                        <div className="emp-row-meta">
                          <span className="dept-tag">
                            {getDepartmentLabel(emp.zenn_department)}
                          </span>
                          {emp.zenn_role && (
                            <span className="role-text">{emp.zenn_role}</span>
                          )}
                        </div>
                      </th>
                      {visibleTrainings.map((trn) => {
                        const pairKey = makePairKey(
                          emp.zenn_employeeid,
                          trn.zenn_trainingid
                        );
                        const enrollment = enrollmentMap.get(pairKey);
                        const state = getCellVisualState(trn, enrollment);
                        const isSelected = selectedKey === pairKey;

                        return (
                          <td key={trn.zenn_trainingid} className="matrix-cell-td">
                            <button
                              type="button"
                              className={`matrix-cell cell-${state} ${isSelected ? 'cell-selected' : ''}`}
                              onClick={() =>
                                onSelectCell({
                                  employee: emp,
                                  training: trn,
                                  enrollment,
                                })
                              }
                            >
                              {state === 'completed' && (
                                <>
                                  <span className="cell-main">
                                    <CheckIcon size={13} />
                                    <span>完了</span>
                                  </span>
                                  <span className="cell-sub">
                                    {formatShortDate(enrollment?.zenn_completedon) || '日付なし'}
                                  </span>
                                </>
                              )}
                              {state === 'in_progress' && (
                                <>
                                  <span className="cell-main">
                                    <ClockIcon size={13} />
                                    <span>受講中</span>
                                  </span>
                                  <span className="cell-sub">
                                    {enrollment?.zenn_note ? 'メモあり' : '記録あり'}
                                  </span>
                                </>
                              )}
                              {state === 'not_started' && (
                                <>
                                  <span className="cell-main">
                                    <span className="status-dot dot-muted" />
                                    <span>未受講</span>
                                  </span>
                                  <span className="cell-sub">記録あり</span>
                                </>
                              )}
                              {state === 'overdue' && (
                                <>
                                  <span className="cell-main">
                                    <AlertIcon size={13} />
                                    <span>期限超過</span>
                                  </span>
                                  <span className="cell-sub">
                                    {enrollment
                                      ? enrollment.zenn_status ===
                                        EnrollmentStatus.InProgress
                                        ? '受講中'
                                        : '未受講'
                                      : '未登録'}
                                  </span>
                                </>
                              )}
                              {state === 'unregistered' && (
                                <span className="cell-unreg">
                                  <PlusIcon size={14} />
                                  <span className="cell-unreg-label">登録</span>
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <footer className="matrix-legend">
          <span className="legend-item">
            <span className="legend-swatch swatch-completed" />
            完了（受講日）
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-in-progress" />
            受講中
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-not-started" />
            未受講（行あり）
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-overdue" />
            期限超過
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-unregistered" />
            未登録（中間テーブルに行なし）
          </span>
        </footer>
      </section>
    </div>
  );
}
