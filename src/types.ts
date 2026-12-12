export type ThemeMode = 'light' | 'dark';
export type AppTab = 'home' | 'timetable' | 'notices' | 'portal';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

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
  mode: 'demo' | 'live';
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
