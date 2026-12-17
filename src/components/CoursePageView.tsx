import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  Link2,
  Mail,
  MapPin,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { DAY_META } from '../data/scheduleMeta';
import type {
  CourseDetailData,
  CourseItem,
  CourseMaterialItem,
  CourseTaskItem,
  PostbackAction,
} from '../types';

interface CoursePageViewProps {
  course: CourseItem;
  detail: CourseDetailData | null;
  loading: boolean;
  error: string | null;
  isLive: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
  onOpenLiveLink: (url?: string | null, postback?: PostbackAction | null) => void;
}

type CourseSubTab = 'overview' | 'tasks' | 'materials' | 'info';
type TaskFilter = 'all' | 'active' | 'report' | 'minutepaper' | 'rikaido' | 'test';

const TASK_FILTERS: { key: TaskFilter; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'active', label: '受付中・未提出' },
  { key: 'report', label: 'レポート' },
  { key: 'minutepaper', label: 'MinutePaper' },
  { key: 'rikaido', label: '理解度調査' },
  { key: 'test', label: '小テスト' },
];

export function CoursePageView({
  course,
  detail,
  loading,
  error,
  isLive,
  onBack,
  onRefresh,
  onNotify,
  onOpenLiveLink,
}: CoursePageViewProps) {
  const [subTab, setSubTab] = useState<CourseSubTab>('overview');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all');
  const [brokenPhotoUrls, setBrokenPhotoUrls] = useState<Record<string, boolean>>({});
  const [photoModal, setPhotoModal] = useState<{ name: string; affiliation: string; src: string } | null>(null);

  const staffList = useMemo(() => {
    if (detail?.staffList && detail.staffList.length > 0) return detail.staffList;
    if (detail?.staff) return [detail.staff];
    return [];
  }, [detail]);

  const getStaffPhotoSrc = (photoUrl?: string | null) => {
    if (!isLive || !photoUrl || brokenPhotoUrls[photoUrl]) return null;
    return `/api/portal/image?url=${encodeURIComponent(photoUrl)}`;
  };

  const dayMeta = DAY_META.find((d) => d.key === course.day);
  const displayCode = detail?.courseCode || course.code;
  const displayRoom = detail?.room || course.room;
  const displayInstructor =
    staffList.length > 0
      ? staffList.map((s) => s.name).filter(Boolean).join(' / ')
      : course.instructor;
  const sourceUrl = detail?.sourceUrl || course.url || null;

  const tasks = detail?.tasks || [];
  const materials = detail?.materials || [];
  const classChanges = detail?.classChanges || [];
  const attendance = detail?.attendance || [];
  const themes = detail?.themes || [];
  const textbooks = detail?.textbooks || [];
  const classMessages = detail?.classMessages || [];
  const selfStudyLinks = detail?.selfStudyLinks || [];

  const openOrUnsubmittedTasks = useMemo(
    () => tasks.filter((t) => t.isOpen || t.isUnsubmitted),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (taskFilter === 'active') return t.isOpen || t.isUnsubmitted;
      if (taskFilter === 'all') return true;
      return t.kind === taskFilter;
    });
  }, [tasks, taskFilter]);

  const textBoxMaterials = useMemo(
    () => materials.filter((m) => m.source === 'text_box'),
    [materials]
  );
  const freeFolderMaterials = useMemo(
    () => materials.filter((m) => m.source === 'free_folder'),
    [materials]
  );

  const subTabs: { key: CourseSubTab; label: string; count?: number }[] = [
    { key: 'overview', label: '概要' },
    {
      key: 'tasks',
      label: '課題・テスト',
      count: openOrUnsubmittedTasks.length > 0 ? openOrUnsubmittedTasks.length : tasks.length,
    },
    { key: 'materials', label: '教材・資料', count: materials.length },
    { key: 'info', label: '講義情報' },
  ];

  const renderTaskCard = (task: CourseTaskItem) => {
    const content = (
      <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className={`tag ${task.isOpen ? 'tag-solid' : ''}`} style={{ fontSize: 10, padding: '2px 8px' }}>
              {task.kindLabel}
            </span>
            {task.openStatus && (
              <span className="tag" style={{ fontSize: 10, padding: '2px 8px' }}>
                {task.openStatus}
              </span>
            )}
            {task.submittedStatus && (
              <span
                className={`tag ${task.isUnsubmitted ? 'tag-solid' : ''}`}
                style={{ fontSize: 10, padding: '2px 8px' }}
              >
                {task.isUnsubmitted ? '未提出' : task.submittedStatus}
              </span>
            )}
          </div>
          {task.url && <ExternalLink size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />}
        </div>

        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.45, color: 'var(--ink)' }}>
          {task.title}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 11, color: 'var(--ink-muted)' }}>
          {task.deadline && (
            <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={11} />
              締切 {task.deadline}
            </span>
          )}
          {task.meta && <span className="mono">{task.meta}</span>}
          {task.feedback && <span>FB: {task.feedback}</span>}
          {task.actionLabel && (
            <span style={{ marginLeft: 'auto', fontWeight: 600, color: 'var(--ink)' }}>
              {task.actionLabel} →
            </span>
          )}
        </div>
      </>
    );

    if (isLive && task.url) {
      return (
        <a
          key={task.id}
          href={task.url}
          target="_blank"
          rel="noreferrer"
          className="card card-interactive"
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            borderColor: task.isOpen && task.isUnsubmitted ? 'var(--ink)' : undefined,
          }}
        >
          {content}
        </a>
      );
    }

    return (
      <button
        key={task.id}
        type="button"
        onClick={() => onNotify(`「${task.title}」はCCSログイン後に提出・確認できます`)}
        className="card card-interactive"
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          textAlign: 'left',
          width: '100%',
        }}
      >
        {content}
      </button>
    );
  };

  const renderMaterialCard = (mat: CourseMaterialItem) => {
    const inner = (
      <>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: 1 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: 'var(--bg-muted)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              {mat.isDownload ? <FileText size={15} /> : <Link2 size={15} />}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.4, wordBreak: 'break-word' }}>
                {mat.title}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 3, fontSize: 11, color: 'var(--ink-muted)' }}>
                {mat.fileName && (
                  <span className="mono" style={{ wordBreak: 'break-all' }}>
                    {mat.fileName}
                  </span>
                )}
                {mat.meta && <span className="mono">{mat.meta}</span>}
              </div>
            </div>
          </div>

          <div style={{ flexShrink: 0, color: 'var(--ink-muted)', marginTop: 4 }}>
            {mat.isDownload ? <Download size={15} /> : <ExternalLink size={15} />}
          </div>
        </div>

        {mat.description && (
          <p
            style={{
              margin: 0,
              fontSize: 12,
              lineHeight: 1.65,
              color: 'var(--ink-secondary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {mat.description}
          </p>
        )}
      </>
    );

    if (isLive && mat.url) {
      const href = mat.isDownload
        ? `/api/portal/download?url=${encodeURIComponent(mat.url)}`
        : mat.url;
      return (
        <a
          key={mat.id}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="card card-interactive"
          style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {inner}
        </a>
      );
    }

    return (
      <button
        key={mat.id}
        type="button"
        onClick={() => onNotify(`「${mat.title}」はCCSログイン後にダウンロードできます`)}
        className="card card-interactive"
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          textAlign: 'left',
          width: '100%',
        }}
      >
        {inner}
      </button>
    );
  };

  const overviewTasks = openOrUnsubmittedTasks.length > 0 ? openOrUnsubmittedTasks : tasks.slice(0, 3);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
    >
      {/* Top Action Strip */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={onBack}
          className="tag"
          style={{ padding: '7px 13px', fontSize: 12 }}
        >
          <ArrowLeft size={14} />
          <span>戻る</span>
        </motion.button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="tag"
              style={{ padding: '7px 12px', fontSize: 11.5 }}
            >
              <span>公式CCSで開く</span>
              <ExternalLink size={13} />
            </a>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onRefresh}
            className="icon-btn"
            style={{ width: 34, height: 34 }}
            aria-label="授業ページを更新"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </motion.button>
        </div>
      </div>

      {/* Hero Course Card */}
      <section className="hero-card dot-surface-inverted">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
              {dayMeta?.short || ''}{course.period}限 ({course.startTime}–{course.endTime})
            </span>
            {displayCode && (
              <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
                {displayCode}
              </span>
            )}
            {course.credits > 0 && (
              <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
                {course.credits}単位
              </span>
            )}
          </div>

          {detail?.year && (
            <span className="mono" style={{ fontSize: 11, color: 'var(--inverted-muted)' }}>
              {detail.year}{detail.term ? ` · ${detail.term}学期` : ''}
            </span>
          )}
        </div>

        <h2 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.3 }}>
          {course.title}
        </h2>

        {(() => {
          const kindOf = (t: string): 'cancel' | 'makeup' | 'room' =>
            /休講/.test(t) ? 'cancel' : /補講/.test(t) ? 'makeup' : 'room';
          const labelOf = { cancel: '休講', makeup: '補講', room: '教室変更' } as const;

          if (classChanges.length > 0) {
            return (
              <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {classChanges.map((chg) => {
                  const kind = chg.type === 'other' ? kindOf(chg.status) : chg.type;
                  return (
                    <div key={chg.id} className={`status-banner is-${kind}`}>
                      <span className={`status-pill is-${kind}`}>{chg.status || labelOf[kind]}</span>
                      {(chg.date || chg.period) && (
                        <span className="status-banner-when">
                          {[chg.date, chg.period].filter(Boolean).join(' ')}
                        </span>
                      )}
                      {chg.room && (
                        <span className="status-banner-room">
                          <MapPin size={12} />
                          {chg.room}
                        </span>
                      )}
                      {chg.note && <span className="status-banner-note">{chg.note}</span>}
                    </div>
                  );
                })}
              </div>
            );
          }

          if (course.statusNote) {
            const kind = course.status === 'cancelled' ? 'cancel' : kindOf(course.statusNote);
            const isGeneric = /^(補講|休講)情報あり$/.test(course.statusNote);
            return (
              <div className={`status-banner is-${kind}`} style={{ marginTop: 14 }}>
                <span className={`status-pill is-${kind}`}>{labelOf[kind]}</span>
                <span className="status-banner-when">
                  {isGeneric ? (loading ? '日程を読み込み中…' : '日程は未取得') : course.statusNote}
                </span>
              </div>
            );
          }
          return null;
        })()}

        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: '1px solid var(--inverted-border)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            fontSize: 12,
            color: 'var(--inverted-muted)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--inverted-ink)', fontWeight: 500 }}>
              <MapPin size={13} />
              {course.campus ? `${course.campus} ` : ''}{displayRoom}
            </span>
            {(() => {
              const firstStaff = staffList[0];
              const thumbSrc = getStaffPhotoSrc(firstStaff?.photoUrl);
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (thumbSrc && firstStaff) {
                      setPhotoModal({ name: firstStaff.name, affiliation: firstStaff.affiliation, src: thumbSrc });
                    } else if (staffList.length > 0) {
                      setSubTab('info');
                    }
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'inherit',
                    cursor: thumbSrc || staffList.length > 0 ? 'pointer' : 'default',
                  }}
                >
                  {thumbSrc && firstStaff?.photoUrl ? (
                    <img
                      src={thumbSrc}
                      alt={firstStaff.name}
                      onError={() =>
                        setBrokenPhotoUrls((prev) => ({ ...prev, [firstStaff.photoUrl!]: true }))
                      }
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        objectPosition: 'center top',
                        border: '1px solid var(--inverted-border)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <User size={13} />
                  )}
                  <span>{displayInstructor}</span>
                </button>
              );
            })()}
            {course.totalSessions > 0 && (
              <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={13} />
                出席 {course.attendedCount}/{course.totalSessions} ({course.attendanceRate}%)
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {detail?.syllabusUrl && (
              <button
                type="button"
                onClick={() => onOpenLiveLink(detail.syllabusUrl, null)}
                className="tag tag-inv"
                style={{ fontSize: 11, padding: '4px 10px' }}
              >
                <BookOpen size={11} />
                <span>シラバス</span>
              </button>
            )}
            {detail?.renrakuUrl && (
              <button
                type="button"
                onClick={() => onOpenLiveLink(detail.renrakuUrl, null)}
                className="tag tag-inv"
                style={{ fontSize: 11, padding: '4px 10px' }}
              >
                <Mail size={11} />
                <span>連絡BOX</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sub-Navigation Pills */}
      <div className="scroll-row">
        {subTabs.map((tab) => {
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              style={{
                position: 'relative',
                padding: '7px 14px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: active ? 'var(--inverted-ink)' : 'var(--ink-secondary)',
                border: active ? '1px solid transparent' : '1px solid var(--border)',
                zIndex: 1,
                transition: 'color 0.2s ease',
              }}
            >
              {active && (
                <motion.span
                  layoutId="course-subtab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 999,
                    background: 'var(--inverted-bg)',
                    zIndex: -1,
                  }}
                />
              )}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="mono" style={{ fontSize: 10, opacity: active ? 0.85 : 0.7 }}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Loading / Error State */}
      {loading && !detail ? (
        <div className="card-grid-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10, opacity: 0.55 }}>
              <div style={{ width: '38%', height: 12, borderRadius: 6, background: 'var(--bg-muted)' }} />
              <div style={{ width: '82%', height: 16, borderRadius: 6, background: 'var(--bg-muted)' }} />
              <div style={{ width: '60%', height: 12, borderRadius: 6, background: 'var(--bg-muted)' }} />
            </div>
          ))}
        </div>
      ) : error && !detail ? (
        <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>{error}</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <motion.button type="button" whileTap={{ scale: 0.98 }} className="btn-secondary" style={{ flex: 1 }} onClick={onRefresh}>
              <RefreshCw size={14} />
              <span>再読み込み</span>
            </motion.button>
            {sourceUrl && (
              <a href={sourceUrl} target="_blank" rel="noreferrer" className="btn-primary" style={{ flex: 1 }}>
                <span>公式CCSで開く</span>
                <ExternalLink size={14} />
              </a>
            )}
          </div>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {subTab === 'overview' && (
            <motion.div
              key="sub-overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="home-grid"
            >
              {/* Left Column: Active Tasks & Latest Materials */}
              <div className="home-col">
                <section>
                  <div className="section-header">
                    <span className="section-title">
                      {openOrUnsubmittedTasks.length > 0 ? '受付中・未提出の課題' : '課題・テスト'}
                    </span>
                    {tasks.length > 0 && (
                      <button type="button" className="section-link" onClick={() => setSubTab('tasks')}>
                        すべて見る ({tasks.length})
                      </button>
                    )}
                  </div>
                  {overviewTasks.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {overviewTasks.map(renderTaskCard)}
                    </div>
                  ) : (
                    <div className="card" style={{ padding: 16, fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      現在登録されている課題・テストはありません。
                    </div>
                  )}
                </section>

                <section>
                  <div className="section-header">
                    <span className="section-title">教材・配布資料</span>
                    {materials.length > 0 && (
                      <button type="button" className="section-link" onClick={() => setSubTab('materials')}>
                        すべて見る ({materials.length})
                      </button>
                    )}
                  </div>
                  {materials.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {materials.slice(0, 4).map(renderMaterialCard)}
                    </div>
                  ) : (
                    <div className="card" style={{ padding: 16, fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      登録されている教材・配布資料はありません。
                    </div>
                  )}
                </section>
              </div>

              {/* Right Column: Attendance Card, Themes Preview, Class Messages */}
              <div className="home-col">
                {attendance.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">出席カード</span>
                      <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                        ○ 出席 · ▲ 遅刻 · × 欠席
                      </span>
                    </div>
                    <div className="card" style={{ padding: 14 }}>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))',
                          gap: 8,
                        }}
                      >
                        {attendance.map((att, idx) => (
                          <div
                            key={`${att.date}-${idx}`}
                            style={{
                              padding: '8px 6px',
                              borderRadius: 12,
                              border: '1px solid var(--border)',
                              background: att.status === 'present' ? 'var(--bg-subtle)' : 'transparent',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                              {att.date}
                            </span>
                            <span
                              style={{
                                fontSize: 14,
                                fontWeight: 700,
                                color: att.status === 'unrecorded' ? 'var(--ink-muted)' : 'var(--ink)',
                              }}
                            >
                              {att.mark}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                )}

                {classMessages.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">連絡BOX</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {classMessages.map((cm) => (
                        <button
                          key={cm.id}
                          type="button"
                          onClick={() => cm.url && onOpenLiveLink(cm.url, null)}
                          className="card card-interactive"
                          style={{ padding: '12px 14px', textAlign: 'left', width: '100%' }}
                        >
                          <div className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                            {cm.date}
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 3 }}>{cm.title}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {themes.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">講義テーマ</span>
                      <button type="button" className="section-link" onClick={() => setSubTab('info')}>
                        全{themes.length}回を見る
                      </button>
                    </div>
                    <div className="card" style={{ padding: 8 }}>
                      {themes.slice(0, 5).map((th, idx) => (
                        <div key={th.index}>
                          <div style={{ padding: '9px 10px', display: 'flex', gap: 10, alignItems: 'baseline' }}>
                            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', width: 34, flexShrink: 0 }}>
                              {th.label}
                            </span>
                            <span style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--ink)' }}>
                              {th.title}
                            </span>
                          </div>
                          {idx < Math.min(4, themes.length - 1) && (
                            <div className="hairline" style={{ margin: '0 10px', width: 'auto' }} />
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {staffList.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">担当教員</span>
                      <button type="button" className="section-link" onClick={() => setSubTab('info')}>
                        プロフィール
                      </button>
                    </div>
                    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {staffList.map((st, idx) => {
                        const photoSrc = getStaffPhotoSrc(st.photoUrl);
                        return (
                          <div key={`${st.name}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                            {photoSrc && st.photoUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPhotoModal({ name: st.name, affiliation: st.affiliation, src: photoSrc })
                                }
                                style={{ padding: 0, flexShrink: 0, borderRadius: 12, overflow: 'hidden' }}
                                title="写真を拡大"
                              >
                                <img
                                  src={photoSrc}
                                  alt={st.name}
                                  onError={() =>
                                    setBrokenPhotoUrls((prev) => ({ ...prev, [st.photoUrl!]: true }))
                                  }
                                  style={{
                                    width: 56,
                                    height: 70,
                                    objectFit: 'cover',
                                    objectPosition: 'center top',
                                    display: 'block',
                                    borderRadius: 12,
                                    border: '1px solid var(--border)',
                                  }}
                                />
                              </button>
                            ) : (
                              <div
                                style={{
                                  width: 56,
                                  height: 70,
                                  borderRadius: 12,
                                  background: 'var(--bg-muted)',
                                  border: '1px solid var(--border)',
                                  display: 'grid',
                                  placeItems: 'center',
                                  color: 'var(--ink-muted)',
                                  flexShrink: 0,
                                }}
                              >
                                <User size={22} />
                              </div>
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>{st.name}</div>
                              {st.affiliation && (
                                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                                  {st.affiliation}
                                </div>
                              )}
                              {photoSrc && (
                                <div style={{ fontSize: 11, color: 'var(--ink-secondary)', marginTop: 4 }}>
                                  写真タップで拡大
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            </motion.div>
          )}

          {subTab === 'tasks' && (
            <motion.div
              key="sub-tasks"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div className="scroll-row">
                {TASK_FILTERS.map((f) => {
                  const active = taskFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setTaskFilter(f.key)}
                      className={`tag ${active ? 'tag-solid' : ''}`}
                      style={{ padding: '6px 12px', fontSize: 11.5 }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {filteredTasks.length > 0 ? (
                <div className="card-grid-2">{filteredTasks.map(renderTaskCard)}</div>
              ) : (
                <div className="card" style={{ padding: '28px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
                  該当する課題・テストはありません。
                </div>
              )}

              {detail && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                  {(
                    [
                      { label: 'レポート一覧', url: detail.sectionLinks.report },
                      { label: 'MinutePaper一覧', url: detail.sectionLinks.enquete },
                      { label: '理解度調査一覧', url: detail.sectionLinks.rikaido },
                      { label: '小テスト一覧', url: detail.sectionLinks.test },
                    ] as const
                  )
                    .filter((x) => Boolean(x.url))
                    .map((x) => (
                      <a
                        key={x.label}
                        href={x.url!}
                        target="_blank"
                        rel="noreferrer"
                        className="tag"
                        style={{ padding: '6px 12px', fontSize: 11 }}
                      >
                        <span>{x.label} (公式CCS)</span>
                        <ExternalLink size={11} />
                      </a>
                    ))}
                </div>
              )}
            </motion.div>
          )}

          {subTab === 'materials' && (
            <motion.div
              key="sub-materials"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
            >
              {textBoxMaterials.length > 0 && (
                <section>
                  <div className="section-header">
                    <span className="section-title">教材BOX</span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {textBoxMaterials.length}件
                    </span>
                  </div>
                  <div className="card-grid-2">{textBoxMaterials.map(renderMaterialCard)}</div>
                </section>
              )}

              {freeFolderMaterials.length > 0 && (
                <section>
                  <div className="section-header">
                    <span className="section-title">フリーフォルダ</span>
                    {detail?.sectionLinks.freeFolder && (
                      <a
                        href={detail.sectionLinks.freeFolder}
                        target="_blank"
                        rel="noreferrer"
                        className="section-link"
                      >
                        管理画面 <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                  <div className="card-grid-2">{freeFolderMaterials.map(renderMaterialCard)}</div>
                </section>
              )}

              {selfStudyLinks.length > 0 && (
                <section>
                  <div className="section-header">
                    <span className="section-title">自学自習リンク</span>
                  </div>
                  <div className="card" style={{ padding: 8 }}>
                    {selfStudyLinks.map((ss, idx) => (
                      <div key={`${ss.label}-${idx}`}>
                        <div style={{ padding: '9px 10px', display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12.5 }}>
                          <span>{ss.label}</span>
                          {ss.code && <span className="mono" style={{ color: 'var(--ink-muted)' }}>{ss.code}</span>}
                        </div>
                        {idx < selfStudyLinks.length - 1 && (
                          <div className="hairline" style={{ margin: '0 10px', width: 'auto' }} />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {materials.length === 0 && selfStudyLinks.length === 0 && (
                <div className="card" style={{ padding: '28px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                  <FolderOpen size={22} strokeWidth={1.6} />
                  <span>登録されている教材・資料はありません。</span>
                </div>
              )}
            </motion.div>
          )}

          {subTab === 'info' && (
            <motion.div
              key="sub-info"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="portal-grid"
            >
              {themes.length > 0 && (
                <section>
                  <div className="section-header">
                    <span className="section-title">講義テーマ（全{themes.length}回）</span>
                  </div>
                  <div className="card" style={{ padding: 8 }}>
                    {themes.map((th, idx) => (
                      <div key={th.index}>
                        <div style={{ padding: '9px 10px', display: 'flex', gap: 10, alignItems: 'baseline' }}>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', width: 34, flexShrink: 0 }}>
                            {th.label}
                          </span>
                          <span style={{ fontSize: 12.5, lineHeight: 1.55 }}>{th.title}</span>
                        </div>
                        {idx < themes.length - 1 && (
                          <div className="hairline" style={{ margin: '0 10px', width: 'auto' }} />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {detail?.syllabusUrl && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">シラバス</span>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onOpenLiveLink(detail.syllabusUrl, null)}
                      className="card card-interactive"
                      style={{
                        width: '100%',
                        padding: '14px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 11,
                            background: 'var(--inverted-bg)',
                            color: 'var(--inverted-ink)',
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <BookOpen size={17} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700 }}>シラバス詳細を開く</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            講義概要・到達目標・成績評価・授業計画
                          </div>
                        </div>
                      </div>
                      <span className="tag" style={{ flexShrink: 0 }}>
                        開く →
                      </span>
                    </motion.button>
                  </section>
                )}

                {attendance.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">出席履歴</span>
                      <CalendarCheck size={14} color="var(--ink-muted)" />
                    </div>
                    <div className="card" style={{ padding: 14 }}>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))',
                          gap: 8,
                        }}
                      >
                        {attendance.map((att, idx) => (
                          <div
                            key={`${att.date}-${idx}`}
                            style={{
                              padding: '8px 6px',
                              borderRadius: 12,
                              border: '1px solid var(--border)',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                              {att.date}
                            </span>
                            <span style={{ fontSize: 14, fontWeight: 700 }}>{att.mark}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                )}

                {textbooks.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">教科書・参考書</span>
                      <GraduationCap size={14} color="var(--ink-muted)" />
                    </div>
                    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {textbooks.map((tb, idx) => (
                        <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <span className="tag" style={{ alignSelf: 'flex-start', fontSize: 10, padding: '2px 7px' }}>
                            {tb.category}
                          </span>
                          <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
                            {tb.title}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {staffList.length > 0 && (
                  <section>
                    <div className="section-header">
                      <span className="section-title">担当教員</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {staffList.map((st, idx) => {
                        const photoSrc = getStaffPhotoSrc(st.photoUrl);
                        return (
                          <div key={`${st.name}-${idx}`} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                              {photoSrc && st.photoUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPhotoModal({ name: st.name, affiliation: st.affiliation, src: photoSrc })
                                  }
                                  style={{ padding: 0, flexShrink: 0, borderRadius: 14, overflow: 'hidden' }}
                                  title="写真を拡大"
                                >
                                  <img
                                    src={photoSrc}
                                    alt={st.name}
                                    onError={() =>
                                      setBrokenPhotoUrls((prev) => ({ ...prev, [st.photoUrl!]: true }))
                                    }
                                    style={{
                                      width: 80,
                                      height: 100,
                                      objectFit: 'cover',
                                      objectPosition: 'center top',
                                      display: 'block',
                                      borderRadius: 14,
                                      border: '1px solid var(--border)',
                                    }}
                                  />
                                </button>
                              ) : (
                                <div
                                  style={{
                                    width: 80,
                                    height: 100,
                                    borderRadius: 14,
                                    background: 'var(--bg-muted)',
                                    border: '1px solid var(--border)',
                                    display: 'grid',
                                    placeItems: 'center',
                                    color: 'var(--ink-muted)',
                                    flexShrink: 0,
                                  }}
                                >
                                  <User size={28} />
                                </div>
                              )}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                                  <div>
                                    <div style={{ fontSize: 16, fontWeight: 700 }}>{st.name}</div>
                                    {st.affiliation && (
                                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                                        {st.affiliation}
                                      </div>
                                    )}
                                  </div>
                                  {st.profileUrl && isLive && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenLiveLink(st.profileUrl, null)}
                                      className="tag"
                                      style={{ fontSize: 11, padding: '5px 10px', flexShrink: 0 }}
                                    >
                                      <span>詳細</span>
                                      <ExternalLink size={11} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                            {st.bio && (
                              <p
                                style={{
                                  margin: 0,
                                  fontSize: 12.5,
                                  lineHeight: 1.75,
                                  color: 'var(--ink-secondary)',
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {st.bio}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <AnimatePresence>
        {photoModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={() => setPhotoModal(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 80,
              background: 'rgba(9, 9, 11, 0.72)',
              display: 'grid',
              placeItems: 'center',
              padding: 20,
              willChange: 'opacity',
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="card"
              style={{
                width: '100%',
                maxWidth: 360,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{photoModal.name}</div>
                  {photoModal.affiliation && (
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {photoModal.affiliation}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoModal(null)}
                  className="icon-btn"
                  aria-label="閉じる"
                >
                  <X size={16} />
                </button>
              </div>
              <img
                src={photoModal.src}
                alt={photoModal.name}
                style={{
                  width: '100%',
                  maxHeight: '72vh',
                  objectFit: 'contain',
                  borderRadius: 14,
                  background: 'var(--bg-muted)',
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
