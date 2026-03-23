export type UserRole = 'lawyer' | 'client' | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  lawFirmId?: string;
  specialty?: string;
  barId?: string;
  photoURL?: string;
  createdAt: string;
}

export interface Case {
  id: string;
  reference: string;
  title: string;
  description: string;
  clientId: string;
  lawyerId: string;
  status: 'open' | 'closed' | 'pending';
  type: string;
  jurisdiction: string;
  createdAt: string;
  updatedAt: string;
}

export type EventType = 'audience' | 'acte' | 'depot' | 'correspondance' | 'reunion' | 'autre';

export interface CaseEvent {
  id: string;
  caseId: string;
  type: EventType;
  date: string;
  rawTranscription: string;
  reportTechnical: string;
  reportClient: string;
  createdBy: string;
  createdAt: string;
}

export interface Hearing {
  id: string;
  caseId: string;
  caseTitle: string;
  title: string;
  date: string; // ISO string
  location: string;
  lawyerId: string;
  type: 'audience' | 'reunion' | 'deadline';
  createdAt: string;
}

export interface Template {
  id: string;
  title: string;
  category: 'rapport' | 'courrier' | 'acte' | 'autre';
  content: string;
  lawyerId: string;
  createdAt: string;
}
