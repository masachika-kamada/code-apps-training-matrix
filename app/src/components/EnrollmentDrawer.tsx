import { useState } from 'react';
import {
  EnrollmentStatus,
  STATUS_OPTIONS,
  formatFullDate,
  getCategoryLabel,
  getDepartmentLabel,
  isTrainingOverdue,
  toIsoDate,
  todayIsoDate,
  type SelectedCell,
} from '../types/training';
import { CloseIcon, DatabaseIcon, TrashIcon } from './Icons';

interface EnrollmentDrawerProps {
  selected: SelectedCell;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    status: number;
    completedOn?: string;
    note: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
}

export function EnrollmentDrawer({
  selected,
  saving,
  onClose,
  onSave,
  onDelete,
}: EnrollmentDrawerProps) {
  const { employee, training, enrollment } = selected;
  const [status, setStatus] = useState<number>(() =>
    enrollment ? Number(enrollment.zenn_status) : EnrollmentStatus.Completed
  );
  const [completedOn, setCompletedOn] = useState<string>(() =>
    enrollment ? toIsoDate(enrollment.zenn_completedon) : todayIsoDate()
  );
  const [note, setNote] = useState<string>(() => enrollment?.zenn_note ?? '');
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);

  const overdue = isTrainingOverdue(training, enrollment);

  const handleStatusPick = (nextStatus: number) => {
    setStatus(nextStatus);
    if (nextStatus === EnrollmentStatus.Completed && !completedOn) {
      setCompletedOn(todayIsoDate());
    }
    if (nextStatus !== EnrollmentStatus.Completed) {
      setCompletedOn('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      status,
      completedOn: completedOn || undefined,
      note,
    });
  };

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        aria-label="受講記録の編集"
      >
        <header className="drawer-header">
          <div>
            <div className="drawer-eyebrow">
              {enrollment ? '受講記録を編集' : '受講記録を新規作成'}
            </div>
            <h2 className="drawer-title">{employee.zenn_name}</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="閉じる"
          >
            <CloseIcon size={18} />
          </button>
        </header>

        <div className="drawer-body">
          <div className="context-card">
            <div className="context-row">
              <span className="context-label">社員</span>
              <span className="context-val">
                {employee.zenn_name}
                <span className="context-meta">
                  {getDepartmentLabel(employee.zenn_department)}
                  {employee.zenn_role ? ` / ${employee.zenn_role}` : ''}
                </span>
              </span>
            </div>
            <div className="context-row">
              <span className="context-label">研修</span>
              <span className="context-val">
                {training.zenn_name}
                <span className="context-meta">
                  {getCategoryLabel(training.zenn_category)}
                  {' ・ '}
                  {training.zenn_isrequired ? '必須' : '任意'}
                  {training.zenn_duedate
                    ? ` ・ 期限 ${formatFullDate(training.zenn_duedate)}`
                    : ''}
                </span>
              </span>
            </div>
            {overdue && (
              <div className="drawer-alert">
                受講期限（{formatFullDate(training.zenn_duedate)}）を過ぎています。
              </div>
            )}
          </div>

          <form id="enrollment-form" className="drawer-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">状態</label>
              <div className="status-picker" role="radiogroup" aria-label="受講状態">
                {STATUS_OPTIONS.map((opt) => {
                  const active = status === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`status-option ${active ? 'active' : ''}`}
                      onClick={() => handleStatusPick(opt.value)}
                      disabled={saving}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="completed-on-input">
                受講日
              </label>
              <div className="date-row">
                <input
                  id="completed-on-input"
                  type="date"
                  className="text-input"
                  value={completedOn}
                  onChange={(e) => setCompletedOn(e.target.value)}
                  disabled={saving}
                />
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setCompletedOn(todayIsoDate())}
                  disabled={saving}
                >
                  今日
                </button>
                {completedOn && (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => setCompletedOn('')}
                    disabled={saving}
                  >
                    クリア
                  </button>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="enrollment-note-input">
                メモ
              </label>
              <textarea
                id="enrollment-note-input"
                className="textarea-input"
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="テスト結果、受講予定、補講メモなどを記録..."
                disabled={saving}
              />
            </div>
          </form>

          <div className="dataverse-meta">
            <div className="dataverse-meta-head">
              <DatabaseIcon size={14} />
              <span>Dataverse 中間テーブル情報</span>
            </div>
            <dl className="meta-dl">
              <div>
                <dt>テーブル</dt>
                <dd>
                  <code>zenn_enrollment</code>
                </dd>
              </div>
              <div>
                <dt>レコード</dt>
                <dd>
                  {enrollment ? (
                    <code>{enrollment.zenn_enrollmentid.slice(0, 8)}...</code>
                  ) : (
                    <span>未作成（保存時に POST で新規作成）</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>ルックアップ</dt>
                <dd>
                  <code>zenn_EmployeeId</code> / <code>zenn_TrainingId</code>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <footer className="drawer-footer">
          {enrollment ? (
            confirmDelete ? (
              <div className="delete-confirm-row">
                <span className="delete-confirm-text">未登録に戻しますか？</span>
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  onClick={onDelete}
                  disabled={saving}
                >
                  削除する
                </button>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={saving}
                >
                  戻る
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-ghost-danger"
                onClick={() => setConfirmDelete(true)}
                disabled={saving}
              >
                <TrashIcon size={14} />
                <span>未登録に戻す</span>
              </button>
            )
          ) : (
            <span />
          )}

          <div className="drawer-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              キャンセル
            </button>
            <button
              type="submit"
              form="enrollment-form"
              className="btn-primary"
              disabled={saving}
            >
              {saving
                ? '保存中...'
                : enrollment
                  ? '更新して保存'
                  : '受講記録を作成'}
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
