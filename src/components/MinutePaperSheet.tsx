import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Send,
  User,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { MinutePaperField, MinutePaperFormData } from '../types';

interface MinutePaperSheetProps {
  open: boolean;
  loading: boolean;
  form: MinutePaperFormData | null;
  error: string | null;
  url: string | null;
  onClose: () => void;
  onRetry: () => void;
  onSubmitted: (updatedForm?: MinutePaperFormData) => void;
}

type Step = 'edit' | 'confirm' | 'done';

function buildInitialValues(fields: MinutePaperField[]): Record<string, string | boolean> {
  const next: Record<string, string | boolean> = {};
  for (const f of fields) {
    if (f.kind === 'checkbox') {
      next[f.name] = Boolean(f.checked);
    } else {
      next[f.name] = f.value || '';
    }
  }
  return next;
}

export function MinutePaperSheet({
  open,
  loading,
  form,
  error,
  url,
  onClose,
  onRetry,
  onSubmitted,
}: MinutePaperSheetProps) {
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [step, setStep] = useState<Step>('edit');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep('edit');
    setSubmitError(null);
    if (form?.fields) {
      setValues(buildInitialValues(form.fields));
    }
  }, [open, form]);

  const hasAnyInput = useMemo(() => {
    if (!form?.fields.length) return false;
    return form.fields.some((f) => {
      const v = values[f.name];
      if (f.kind === 'checkbox') return v === true;
      return typeof v === 'string' && v.trim().length > 0;
    });
  }, [form, values]);

  const overLimitField = useMemo(() => {
    if (!form?.fields.length) return null;
    for (const f of form.fields) {
      if (f.kind === 'textarea' && f.maxLength) {
        const v = typeof values[f.name] === 'string' ? (values[f.name] as string) : '';
        if (v.length > f.maxLength) return f;
      }
    }
    return null;
  }, [form, values]);

  const handleConfirmSubmit = async () => {
    if (!form || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/minutepaper/submit', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: form.url || url,
          answers: values,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '送信に失敗しました。');
      }
      setStep('done');
      onSubmitted(data.form as MinutePaperFormData | undefined);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '送信に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  const renderAnswerSummary = (f: MinutePaperField) => {
    const v = values[f.name];
    if (f.kind === 'checkbox') {
      return v ? `${f.label}（選択）` : null;
    }
    if (f.kind === 'radio') {
      const matched = f.options.find((o) => o.value === v);
      return matched ? matched.label : null;
    }
    if (f.kind === 'select') {
      const matched = f.options.find((o) => o.value === v);
      return matched ? matched.label : String(v || '');
    }
    return typeof v === 'string' && v.trim() ? v : null;
  };

  const targetOpenUrl = form?.url || url;

  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className="tag tag-solid" style={{ fontSize: 10.5, padding: '2px 9px' }}>
                {form?.typeLabel || 'MinutePaper'}
              </span>
              {form && (
                <span
                  className="tag"
                  style={{
                    fontSize: 10.5,
                    padding: '2px 9px',
                    fontWeight: 600,
                  }}
                >
                  {step === 'done' || form.alreadyAnswered ? '回答済み' : '未回答'}
                </span>
              )}
              {form?.answerWay && (
                <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{form.answerWay}</span>
              )}
            </div>
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700, lineHeight: 1.38 }}>
              {form?.title || 'ミニッツペーパー'}
            </h3>
            {form && (form.dueDate || form.author) && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 12,
                  marginTop: 8,
                  fontSize: 12,
                  color: 'var(--ink-secondary)',
                }}
              >
                {form.dueDate && (
                  <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                    <Clock size={12} />
                    期限 {form.dueDate}
                  </span>
                )}
                {form.author && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--ink-muted)' }}>
                    <User size={12} />
                    {form.author}
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {targetOpenUrl && (
              <a
                href={targetOpenUrl}
                target="_blank"
                rel="noreferrer"
                className="icon-btn"
                aria-label="公式CCSで開く"
                title="公式CCSで開く"
              >
                <ExternalLink size={15} />
              </a>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="hairline" />

        {/* Loading / Error */}
        {loading ? (
          <div style={{ padding: '40px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Loader2 size={22} className="spin" />
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              フォームを読み込み中...
            </span>
          </div>
        ) : error ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '12px 0' }}>
            <div className="card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={onRetry}>
                再読み込み
              </button>
              {targetOpenUrl && (
                <a href={targetOpenUrl} target="_blank" rel="noreferrer" className="btn-primary">
                  <span>公式CCSで開く</span>
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>
        ) : !form ? null : step === 'done' ? (
          <div
            style={{
              padding: '28px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                background: 'var(--inverted-bg)',
                color: 'var(--inverted-ink)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <CheckCircle2 size={24} />
            </div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>送信が完了しました</div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
              CCS2へ回答を登録しました。ホームの一覧も自動で更新されます。
            </p>
            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: 8, width: '100%' }}
              onClick={onClose}
            >
              閉じる
            </button>
          </div>
        ) : step === 'confirm' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>
              以下の内容で送信してよろしいですか？
            </div>

            <div
              className="card"
              style={{
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                background: 'var(--bg-subtle)',
              }}
            >
              {form.fields.map((f) => {
                const summary = renderAnswerSummary(f);
                if (!summary) return null;
                return (
                  <div key={f.name}>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 4 }}>{f.label}</div>
                    <div
                      style={{
                        fontSize: 14,
                        lineHeight: 1.75,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        color: 'var(--ink)',
                      }}
                    >
                      {summary}
                    </div>
                  </div>
                );
              })}
            </div>

            {submitError && (
              <div
                className="card"
                style={{
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  borderColor: 'var(--ink)',
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{submitError}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting}
                onClick={() => {
                  setSubmitError(null);
                  setStep('edit');
                }}
                style={{ flex: 1 }}
              >
                <ArrowLeft size={14} />
                <span>修正する</span>
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                className="btn-primary"
                disabled={submitting}
                onClick={() => void handleConfirmSubmit()}
                style={{ flex: 1.5 }}
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    <span>送信中...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>この内容で送信する</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Prompt / Description */}
            {form.description && (
              <div
                className="card"
                style={{
                  padding: '14px 16px',
                  background: 'var(--bg-subtle)',
                  fontSize: 13.5,
                  lineHeight: 1.75,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  color: 'var(--ink)',
                }}
              >
                {form.description}
              </div>
            )}

            {/* Status banner if already answered or closed */}
            {form.statusText && (form.alreadyAnswered || !form.canSubmit) && (
              <div
                className="card"
                style={{
                  padding: '11px 14px',
                  fontSize: 12.5,
                  color: 'var(--ink-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                <span>{form.statusText}</span>
              </div>
            )}

            {/* Dynamic Form Fields */}
            {form.fields.map((field) => {
              if (field.kind === 'textarea') {
                const strVal = typeof values[field.name] === 'string' ? (values[field.name] as string) : '';
                const maxLen = field.maxLength || 3000;
                const isOver = strVal.length > maxLen;
                return (
                  <div key={field.name} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <label htmlFor={`mp-${field.name}`} style={{ fontSize: 13, fontWeight: 700 }}>
                        回答内容
                      </label>
                      <span
                        className="mono"
                        style={{
                          fontSize: 11.5,
                          color: isOver ? '#dc2626' : 'var(--ink-muted)',
                          fontWeight: isOver ? 700 : 500,
                        }}
                      >
                        {strVal.length} / {maxLen}文字
                      </span>
                    </div>
                    <textarea
                      id={`mp-${field.name}`}
                      value={strVal}
                      onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                      placeholder="回答を入力してください（学籍番号・氏名の記入は不要です）"
                      rows={6}
                      style={{
                        width: '100%',
                        minHeight: 168,
                        padding: '14px 16px',
                        borderRadius: 14,
                        border: `1.5px solid ${isOver ? '#dc2626' : 'var(--border-strong)'}`,
                        background: 'var(--surface)',
                        color: 'var(--ink)',
                        fontSize: 14.5,
                        lineHeight: 1.7,
                        resize: 'vertical',
                        outline: 'none',
                        fontFamily: 'inherit',
                      }}
                    />
                  </div>
                );
              }

              if (field.kind === 'radio') {
                const selectedVal = typeof values[field.name] === 'string' ? (values[field.name] as string) : '';
                return (
                  <div key={field.name} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{field.label}</div>
                    <div className="home-group-card">
                      {field.options.map((opt, idx) => {
                        const checked = selectedVal === opt.value;
                        return (
                          <div key={`${field.name}-${opt.value}-${idx}`}>
                            <button
                              type="button"
                              className="home-row"
                              style={{ padding: '13px 14px', alignItems: 'center' }}
                              onClick={() => setValues((prev) => ({ ...prev, [field.name]: opt.value }))}
                            >
                              <span
                                style={{
                                  width: 20,
                                  height: 20,
                                  borderRadius: '50%',
                                  border: `2px solid ${checked ? 'var(--inverted-bg)' : 'var(--border-strong)'}`,
                                  display: 'grid',
                                  placeItems: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                {checked && (
                                  <span
                                    style={{
                                      width: 10,
                                      height: 10,
                                      borderRadius: '50%',
                                      background: 'var(--inverted-bg)',
                                    }}
                                  />
                                )}
                              </span>
                              <span style={{ flex: 1, fontSize: 14, fontWeight: checked ? 700 : 500, lineHeight: 1.45 }}>
                                {opt.label}
                              </span>
                            </button>
                            {idx < field.options.length - 1 && (
                              <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              if (field.kind === 'checkbox') {
                const checked = Boolean(values[field.name]);
                return (
                  <button
                    key={field.name}
                    type="button"
                    className="card card-interactive"
                    style={{
                      padding: '13px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      width: '100%',
                      textAlign: 'left',
                    }}
                    onClick={() => setValues((prev) => ({ ...prev, [field.name]: !checked }))}
                  >
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 6,
                        border: `1.5px solid ${checked ? 'var(--inverted-bg)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--inverted-bg)' : 'transparent',
                        color: 'var(--inverted-ink)',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {checked && <Check size={12} strokeWidth={2.8} />}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: checked ? 700 : 500 }}>{field.label}</span>
                  </button>
                );
              }

              if (field.kind === 'select') {
                const strVal = typeof values[field.name] === 'string' ? (values[field.name] as string) : '';
                return (
                  <div key={field.name} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label htmlFor={`mp-${field.name}`} style={{ fontSize: 13, fontWeight: 700 }}>
                      {field.label}
                    </label>
                    <select
                      id={`mp-${field.name}`}
                      value={strVal}
                      onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                      className="input-mono"
                    >
                      {field.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }

              // text input
              const strVal = typeof values[field.name] === 'string' ? (values[field.name] as string) : '';
              return (
                <div key={field.name} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label htmlFor={`mp-${field.name}`} style={{ fontSize: 13, fontWeight: 700 }}>
                    {field.label}
                  </label>
                  <input
                    id={`mp-${field.name}`}
                    type="text"
                    value={strVal}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                    className="input-mono"
                  />
                </div>
              );
            })}

            {/* Actions */}
            {form.canSubmit ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                className="btn-primary"
                disabled={!hasAnyInput || Boolean(overLimitField)}
                onClick={() => {
                  setSubmitError(null);
                  setStep('confirm');
                }}
                style={{
                  width: '100%',
                  opacity: !hasAnyInput || overLimitField ? 0.45 : 1,
                }}
              >
                <span>送信内容を確認</span>
                <Send size={14} />
              </motion.button>
            ) : (
              targetOpenUrl && (
                <a href={targetOpenUrl} target="_blank" rel="noreferrer" className="btn-secondary" style={{ width: '100%' }}>
                  <span>公式CCSで開く</span>
                  <ExternalLink size={14} />
                </a>
              )
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
