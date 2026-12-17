export type ThemeColorId = 'mono' | 'paper' | 'sage' | 'orange' | 'navy';
export type ThemeAppearance = 'light' | 'dark' | 'auto';
export type ResolvedThemeId = ThemeColorId;
export type ThemeMode = 'auto' | 'light' | 'dark' | 'paper' | 'sage' | 'orange' | 'dusk' | 'navy';
export type AppTab = 'home' | 'timetable' | 'messages' | 'notices' | 'portal' | 'settings';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type MessageFolder = 'all' | 'jugyou' | 'hitudoku' | 'soudan' | 'reply';

export interface CcsMessageCounts {
  all: number;
  jugyou: number;
  hitudoku: number;
  soudan: number;
  reply: number;
}

export interface CcsMessageItem {
  id: string;
  kind: 'message' | 'inquiry';
  category: string;
  date: string;
  sender: string;
  courseName?: string;
  subject: string;
  statusText?: string;
  unread: boolean;
  closed?: boolean;
  deadline?: string;
  url?: string | null;
}

export interface CcsMessageListData {
  folder: MessageFolder;
  page: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
  counts: CcsMessageCounts;
  messages: CcsMessageItem[];
  composeUrl?: string | null;
  pageUrl?: string;
}

export interface CcsMessageAttachment {
  name: string;
  url: string;
}

export interface CcsMessageLink {
  label: string;
  url: string;
  isExternal: boolean;
}

export interface CcsMessageReply {
  author?: string;
  date?: string;
  body: string;
}

export interface CcsMessageDetail {
  kind: 'message' | 'inquiry';
  renSeq?: string;
  subject: string;
  sender: string;
  courseName?: string;
  sentAt?: string;
  deadline?: string;
  status?: string;
  body: string;
  links: CcsMessageLink[];
  attachments: CcsMessageAttachment[];
  replies: CcsMessageReply[];
  replyUrl?: string | null;
  sourceUrl?: string | null;
}

export interface PostbackAction {
  eventTarget: string;
  eventArgument: string;
}

export interface ClassAlert {
  id: string;
  type: 'cancel' | 'room' | 'makeup';
  course: string;
  detail: string;
  date: string;
  period?: string;
  url?: string | null;
  postback?: PostbackAction | null;
}

export interface CourseItem {
  id: string;
  day: DayKey;
  period: 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  title: string;
  code: string;
  instructor: string;
  campus: string;
  room: string;
  credits: number;
  attendanceRate: number;
  attendedCount: number;
  totalSessions: number;
  status?: 'normal' | 'cancelled' | 'room_changed';
  statusNote?: string;
  syllabusSummary: string;
  materials: { id: string; title: string; date: string; type: 'PDF' | 'SLIDE' | 'LINK' }[];
  url?: string | null;
  postback?: PostbackAction | null;
}

export interface AssignmentItem {
  id: string;
  courseTitle: string;
  title: string;
  dueDate: string;
  dueLabel: string;
  urgent: boolean;
  completed: boolean;
  url?: string | null;
  postback?: PostbackAction | null;
}

export interface SurveyItem {
  id: string;
  title: string;
  courseTitle?: string;
  dueDate?: string;
  dueLabel: string;
  urgent: boolean;
  completed: boolean;
  url?: string | null;
  postback?: PostbackAction | null;
}

export interface NoticeAttachment {
  name: string;
  size?: string;
  url: string;
}

export interface NoticeDetailData {
  url: string;
  title: string;
  important: boolean;
  categories: string[];
  sender: string;
  date: string;
  endDate: string;
  body: string;
  attachments: NoticeAttachment[];
  links: { label: string; url: string }[];
}

export interface CreditsCategoryItem {
  name: string;
  required: number | null;
  earned: number;
  inProgress: number;
  shortage: number;
  freeElective: number | null;
  isTotal: boolean;
}

export interface CreditsUnacquiredItem {
  category: string;
  title: string;
  credits: number | null;
  year: string;
}

export interface CreditsGpaRow {
  year: string;
  s: number;
  a: number;
  b: number;
  c: number;
  d: number;
  gpa: string;
  pr: string;
}

export interface CreditsGradeRecord {
  id: string;
  title: string;
  grade: string;
  credits: number;
  instructor: string;
  term: string;
  category: string;
  attendance: string;
}

export interface CreditsGradesData {
  url: string;
  remainingText: string;
  remoteText: string;
  gpaTotal: CreditsGpaRow | null;
  gpaRows: CreditsGpaRow[];
  categories: CreditsCategoryItem[];
  unacquiredRequired: CreditsUnacquiredItem[];
  records: CreditsGradeRecord[];
}

export interface NoticeItem {
  id: string;
  title: string;
  summary: string;
  body?: string;
  date: string;
  category: 'important' | 'class_change' | 'academic' | 'career';
  sender: string;
  unread: boolean;
  attachments?: string[];
  url?: string | null;
  postback?: PostbackAction | null;
}

export interface MenuLinkItem {
  id: string;
  label: string;
  section: string;
  url?: string | null;
  postback?: PostbackAction | null;
  description?: string;
}

export interface CleanTableCell {
  text: string;
  isHeader: boolean;
  url?: string | null;
  postback?: PostbackAction | null;
}

export interface CleanDocument {
  url: string;
  title: string;
  blocks: { type: 'heading' | 'text'; text: string }[];
  tables: { rows: CleanTableCell[][] }[];
  actions: { label: string; url?: string | null; postback?: PostbackAction | null }[];
}

export interface StudentProfile {
  loginId: string;
  name: string;
  campus: string;
  department: string;
  year?: string;
  gpa?: number;
  earnedCredits?: number;
  inProgressCredits?: number;
  requiredCredits?: number;
}

export interface PortalPayload {
  mode: 'live';
  pageUrl?: string;
  pageTitle?: string;
  fetchedAt: string;
  profile: StudentProfile;
  courses: CourseItem[];
  alerts: ClassAlert[];
  notices: NoticeItem[];
  assignments: AssignmentItem[];
  surveys: SurveyItem[];
  menuLinks: MenuLinkItem[];
  cleanDocument?: CleanDocument | null;
}

export interface CourseAttendanceEntry {
  date: string;
  mark: string;
  status: 'present' | 'late' | 'absent' | 'unrecorded';
}

export interface CourseTaskItem {
  id: string;
  kind: 'report' | 'minutepaper' | 'rikaido' | 'test' | 'clicker';
  kindLabel: string;
  title: string;
  startAt: string;
  deadline: string;
  openStatus: string;
  isOpen: boolean;
  submittedStatus: string;
  isUnsubmitted: boolean;
  feedback: string;
  meta: string;
  actionLabel: string;
  url?: string | null;
}

export interface CourseMaterialItem {
  id: string;
  source: 'text_box' | 'free_folder';
  title: string;
  fileName: string;
  description: string;
  meta: string;
  url?: string | null;
  isExternal: boolean;
  isDownload: boolean;
}

export interface CourseClassMessage {
  id: string;
  date: string;
  title: string;
  url?: string | null;
}

export interface CourseSelfStudyLink {
  label: string;
  code: string;
  url?: string | null;
}

export interface CourseThemeItem {
  index: number;
  label: string;
  title: string;
}

export interface CourseTextbookItem {
  category: string;
  title: string;
}

export interface CourseStaffInfo {
  name: string;
  affiliation: string;
  bio: string;
  profileUrl?: string | null;
  photoUrl?: string | null;
}

export interface CourseDetailData {
  sourceUrl: string;
  headerTitle: string;
  courseCode: string;
  year: string;
  term: string;
  room: string;
  syllabusUrl?: string | null;
  renrakuUrl?: string | null;
  sectionLinks: {
    report?: string | null;
    enquete?: string | null;
    rikaido?: string | null;
    test?: string | null;
    clicker?: string | null;
    freeFolder?: string | null;
  };
  classChanges?: CourseClassChangeItem[];
  attendance: CourseAttendanceEntry[];
  tasks: CourseTaskItem[];
  materials: CourseMaterialItem[];
  classMessages: CourseClassMessage[];
  selfStudyLinks: CourseSelfStudyLink[];
  themes: CourseThemeItem[];
  textbooks: CourseTextbookItem[];
  staff: CourseStaffInfo | null;
  staffList?: CourseStaffInfo[];
}

export interface CourseClassChangeItem {
  id: string;
  type: 'cancel' | 'makeup' | 'room' | 'other';
  date: string;
  period: string;
  room: string;
  status: string;
  note: string;
}

export type CalendarEventKind = 'chapel' | 'event' | 'lecture' | 'club';

export interface CalendarEventItem {
  id: string;
  date: string;
  kind: CalendarEventKind;
  title: string;
  rawTitle: string;
  campus: string | null;
  period: number | null;
  url: string | null;
  postback: PostbackAction | null;
  courseId: string | null;
}

export interface CalendarDayItem {
  date: string;
  day: number;
  dayLabel: string;
  isOtherMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  isSaturday: boolean;
  isSunday: boolean;
  isHoliday: boolean;
  isBreak: boolean;
  isExam: boolean;
  events: CalendarEventItem[];
}

export interface CalendarMonthData {
  sourceUrl: string;
  ym: string;
  year: number;
  month: number;
  label: string;
  hasPrev: boolean;
  hasNext: boolean;
  hasThisMonth: boolean;
  annualPdfUrl: string | null;
  days: CalendarDayItem[];
}

export interface SyllabusMetaItem {
  label: string;
  value: string;
}

export interface SyllabusSection {
  id: string;
  group: 'overview' | 'evaluation' | 'study' | 'other';
  title: string;
  body: string;
}

export interface SyllabusEvaluationItem {
  label: string;
  weight: number | null;
  weightText: string;
  detail: string;
}

export interface SyllabusScheduleItem {
  index: number;
  label: string;
  theme: string;
  detail: string;
  prep: string;
}

export interface SyllabusTextbookItem {
  category: string;
  title: string;
}

export interface SyllabusStaffItem {
  name: string;
  affiliation: string;
  profileUrl?: string | null;
}

export interface SyllabusData {
  url: string;
  title: string;
  courseCode: string;
  year: string;
  term: string;
  credits: string;
  schedule: string;
  room: string;
  instructor: string;
  department: string;
  category: string;
  format: string;
  metaItems: SyllabusMetaItem[];
  sections: SyllabusSection[];
  evaluationItems: SyllabusEvaluationItem[];
  scheduleItems: SyllabusScheduleItem[];
  textbooks: SyllabusTextbookItem[];
  staffList: SyllabusStaffItem[];
  extraTables: { title: string; rows: CleanTableCell[][] }[];
}
