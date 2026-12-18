export interface SubSection {
  id: string;
  name: string;
}

export interface Division {
  id: string;
  num: string;
  name: string;
  isPool?: boolean;
  sections?: SubSection[];
}

export type LeadershipRole = '' | 'หัวหน้ากลุ่ม' | 'หัวหน้าฝ่าย';

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  staffType: string;
  divisionId: string;
  sectionId?: string;
  leadershipRole?: LeadershipRole;
  workLocation?: string;
}

export enum ViewMode {
  BOARD = 'board',
  TABLE = 'table',
  DASHBOARD = 'dashboard',
  FLOWCHART = 'flowchart',
  REPORT = 'report',
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  title: string;
  variant: 'success' | 'info' | 'danger';
  action?: ToastAction;
}

export type ActivityKind = 'move' | 'add' | 'edit' | 'delete' | 'import' | 'role' | 'place' | 'division';

export interface ActivityEntry {
  id: string;
  ts: number;
  kind: ActivityKind;
  text: string;
}

export interface WorkspaceSnapshot {
  divisions: Division[];
  staff: StaffMember[];
  label: string;
}
