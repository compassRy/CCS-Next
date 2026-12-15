import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { CcsFolderData } from '../types';

interface CcsFolderSheetProps {
  open: boolean;
  loading: boolean;
  folder: CcsFolderData | null;
  error: string | null;
  onClose: () => void;
  onNavigate: (url: string) => void;
  onRefresh: () => void;
  onUpdated: (folder: CcsFolderData, message: string) => void;
}

type ComposeMode = null | 'file' | 'folder' | 'link';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました。'));
    reader.readAsDataURL(file);
  });
}

export function CcsFolderSheet({
  open,
  loading,
  folder,
  error,
  onClose,
  onNavigate,
  onRefresh,
  onUpdated,
}: CcsFolderSheetProps) {
  const [composeMode, setComposeMode] = useState<ComposeMode>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetCompose = () => {
    setComposeMode(null);
    setSelectedFile(null);
    setDisplayName('');
    setLinkUrl('');
    setExplanation('');
    setSubmitError(null);
  };

  const openCompose = (mode: ComposeMode) => {
    setComposeMode((prev) => (prev === mode ? null : mode));
    setSubmitError(null);
    setSelectedFile(null);
    setDisplayName('');
    setLinkUrl('');
    setExplanation('');
  };

  const handleUploadFile = async () => {
    if (!folder?.addFileUrl || !selectedFile || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const dataBase64 = await fileToBase64(selectedFile);
      const res = await fetch('/api/folder/upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addFileUrl: folder.addFileUrl,
          folderUrl: folder.url,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          dataBase64,
          displayName: displayName.trim(),
          explanation: explanation.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.folder) {
        throw new Error(data.error || 'ファイルの登録に失敗しました。');
      }
      resetCompose();
      onUpdated(data.folder as CcsFolderData, 'ファイルをCCSフォルダに登録しました');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'ファイルの登録に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!folder?.addFolderUrl || !displayName.trim() || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/folder/mkdir', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addFolderUrl: folder.addFolderUrl,
          folderUrl: folder.url,
          name: displayName.trim(),
          explanation: explanation.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.folder) {
        throw new Error(data.error || 'フォルダの作成に失敗しました。');
      }
      resetCompose();
      onUpdated(data.folder as CcsFolderData, 'フォルダを作成しました');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'フォルダの作成に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateLink = async () => {
    if (!folder?.addLinkUrl || !linkUrl.trim() || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/folder/link', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addLinkUrl: folder.addLinkUrl,
          folderUrl: folder.url,
          url: linkUrl.trim(),
          name: displayName.trim(),
          explanation: explanation.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.folder) {
        throw new Error(data.error || 'リンクURLの登録に失敗しました。');
      }
      resetCompose();
      onUpdated(data.folder as CcsFolderData, 'リンクURLを登録しました');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'リンクURLの登録に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteItem = async (itemId: string, checkboxName: string) => {
    if (!folder || deletingId) return;
    setDeletingId(itemId);
    setSubmitError(null);
    try {
      const res = await fetch('/api/folder/delete', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderUrl: folder.url,
          checkboxName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.folder) {
        throw new Error(data.error || '削除に失敗しました。');
      }
      setConfirmDeleteId(null);
      onUpdated(data.folder as CcsFolderData, '削除しました');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '削除に失敗しました。');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Folder size={18} />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>CCSフォルダ</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button type="button" className="icon-btn" onClick={onRefresh} aria-label="更新" disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
            {folder?.url && (
              <a
                href={folder.url}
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

        {/* Folder Tree Switcher */}
        {folder && folder.trees.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {folder.trees.map((t) => (
              <button
                key={t.url}
                type="button"
                onClick={() => {
                  resetCompose();
                  onNavigate(t.url);
                }}
                className={`tag ${t.active ? 'tag-solid' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12, fontWeight: 600 }}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Capacity Bar */}
        {folder && folder.capacityText && (
          <div className="card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 11.5, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                {folder.capacityText}
              </span>
              <span className="mono" style={{ fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                {folder.capacityPercent.toFixed(1)}%
              </span>
            </div>
            <div
              style={{
                height: 6,
                borderRadius: 999,
                background: 'var(--bg-muted)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, Math.max(0, folder.capacityPercent))}%`,
                  borderRadius: 999,
                  background: 'var(--inverted-bg)',
                }}
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {folder && (folder.addFileUrl || folder.addFolderUrl || folder.addLinkUrl) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {folder.addFileUrl && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => openCompose('file')}
                className={composeMode === 'file' ? 'btn-primary' : 'btn-secondary'}
                style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
              >
                <Upload size={14} />
                <span>ファイルを追加</span>
              </motion.button>
            )}
            {folder.addFolderUrl && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => openCompose('folder')}
                className={composeMode === 'folder' ? 'btn-primary' : 'btn-secondary'}
                style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
              >
                <FolderPlus size={14} />
                <span>フォルダ作成</span>
              </motion.button>
            )}
            {folder.addLinkUrl && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => openCompose('link')}
                className={composeMode === 'link' ? 'btn-primary' : 'btn-secondary'}
                style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
              >
                <Plus size={14} />
                <span>リンクURL</span>
              </motion.button>
            )}
          </div>
        )}

        {/* Compose Form */}
        {composeMode && (
          <div
            className="card"
            style={{
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: 'var(--bg-subtle)',
            }}
          >
            {composeMode === 'file' && (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>ファイルをCCSフォルダに登録</div>
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedFile(f);
                  }}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="card card-interactive"
                  style={{
                    padding: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: 13,
                    fontWeight: 600,
                    width: '100%',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedFile
                      ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
                      : 'ファイルを選択してください...'}
                  </span>
                  <Upload size={15} style={{ flexShrink: 0 }} />
                </button>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="表示名（省略時は元のファイル名）"
                  maxLength={30}
                  className="input-mono"
                />
                <textarea
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="説明（任意）"
                  rows={2}
                  className="input-mono"
                  style={{ resize: 'vertical', minHeight: 68 }}
                />
              </>
            )}

            {composeMode === 'folder' && (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>新しいフォルダを作成</div>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="フォルダ名（必須・30文字まで）"
                  maxLength={30}
                  className="input-mono"
                />
                <textarea
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="説明（任意・100文字まで）"
                  maxLength={100}
                  rows={2}
                  className="input-mono"
                  style={{ resize: 'vertical', minHeight: 68 }}
                />
              </>
            )}

            {composeMode === 'link' && (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>リンクURLを登録</div>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://... （必須）"
                  className="input-mono"
                />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="名前（30文字まで・省略可）"
                  maxLength={30}
                  className="input-mono"
                />
                <textarea
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="説明（任意）"
                  rows={2}
                  className="input-mono"
                  style={{ resize: 'vertical', minHeight: 68 }}
                />
              </>
            )}

            {submitError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#dc2626' }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>{submitError}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={resetCompose} disabled={submitting} style={{ flex: 1 }}>
                キャンセル
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  submitting ||
                  (composeMode === 'file' && !selectedFile) ||
                  (composeMode === 'folder' && !displayName.trim()) ||
                  (composeMode === 'link' && !linkUrl.trim())
                }
                onClick={() => {
                  if (composeMode === 'file') void handleUploadFile();
                  else if (composeMode === 'folder') void handleCreateFolder();
                  else void handleCreateLink();
                }}
                style={{ flex: 1.4 }}
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className="spin" />
                    <span>登録中...</span>
                  </>
                ) : (
                  <span>登録する</span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Breadcrumbs */}
        {folder && folder.breadcrumbs.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
            {folder.breadcrumbs.map((b, i) => (
              <span key={`${b.label}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {b.url ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(b.url!)}
                    style={{ textDecoration: 'underline', color: 'var(--ink-secondary)', fontWeight: 600 }}
                  >
                    {b.label}
                  </button>
                ) : (
                  <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{b.label}</span>
                )}
                {i < folder.breadcrumbs.length - 1 && <ChevronRight size={12} />}
              </span>
            ))}
          </div>
        )}

        {/* Loading / Error / Items */}
        {loading && !folder ? (
          <div style={{ padding: '36px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Loader2 size={22} className="spin" />
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              CCSフォルダを読み込み中...
            </span>
          </div>
        ) : error ? (
          <div className="card" style={{ padding: '14px 16px', fontSize: 13, color: 'var(--ink-secondary)' }}>
            {error}
          </div>
        ) : folder && folder.items.length === 0 ? (
          <div className="card" style={{ padding: '26px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
            登録されているファイルはありません。
          </div>
        ) : folder ? (
          <div className="home-group-card">
            {folder.items.map((item, idx) => {
              const Icon = item.kind === 'folder' ? Folder : item.kind === 'link' ? Link2 : FileText;
              const isFolder = item.kind === 'folder';
              const isLink = item.kind === 'link';
              const href = isLink ? item.url : `/api/portal/download?url=${encodeURIComponent(item.downloadUrl || item.url)}`;
              const isConfirming = confirmDeleteId === item.id;
              const isDeleting = deletingId === item.id;
              const inner = (
                <>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: 'var(--bg-muted)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={15} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, wordBreak: 'break-word' }}>
                      {item.name}
                    </div>
                    {(item.size || item.updatedAt) && (
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {[item.size, item.updatedAt].filter(Boolean).join(' · ')}
                      </div>
                    )}
                    {item.description && (
                      <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                        {item.description}
                      </div>
                    )}
                  </div>
                  {isFolder ? (
                    <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  ) : isLink ? (
                    <ExternalLink size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  ) : (
                    <Download size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  )}
                </>
              );

              return (
                <div key={item.id}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {isFolder ? (
                        <button type="button" className="home-row" style={{ padding: '12px 14px' }} onClick={() => onNavigate(item.url)}>
                          {inner}
                        </button>
                      ) : (
                        <a href={href} target="_blank" rel="noreferrer" className="home-row" style={{ padding: '12px 14px' }}>
                          {inner}
                        </a>
                      )}
                    </div>
                    {item.checkboxName && (
                      <div style={{ paddingRight: 10, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteItem(item.id, item.checkboxName!)}
                              className="tag"
                              style={{
                                padding: '5px 9px',
                                fontSize: 11,
                                fontWeight: 700,
                                background: '#dc2626',
                                color: '#ffffff',
                                borderColor: '#dc2626',
                              }}
                            >
                              {isDeleting ? '削除中...' : '削除する'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="tag"
                              style={{ padding: '5px 8px', fontSize: 11 }}
                            >
                              取消
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="icon-btn"
                            style={{ width: 30, height: 30 }}
                            aria-label={`${item.name} を削除`}
                            title="削除"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {idx < folder.items.length - 1 && (
                    <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
