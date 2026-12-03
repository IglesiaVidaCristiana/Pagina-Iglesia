export type UserRole =
  | 'admin'
  | 'ujier'
  | 'lider_formacion'
  | 'lider_ministerio'
  | 'pendiente';

export type AssignableRole = Exclude<UserRole, 'pendiente'>;

export type MinistryEnrollmentStatus =
  | 'En proceso'
  | 'Completado'
  | 'Pausado'
  | 'Cancelado';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  ujier: 'Ujier / Líder de Grupo de Crecimiento',
  lider_formacion: 'Líder de formación',
  lider_ministerio: 'Líder de ministerio',
  pendiente: 'Pendiente de asignación',
};

export const ENROLLMENT_STATUSES: MinistryEnrollmentStatus[] = [
  'En proceso',
  'Completado',
  'Pausado',
  'Cancelado',
];

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserInvitation {
  id: string;
  email: string;
  full_name: string;
  role: AssignableRole;
  assigned_ministry_ids: string[];
  created_by: string | null;
  created_at: string;
}

export interface Person {
  id: string;
  full_name: string;
  phone: string | null;
  residence: string | null;
  photo_path: string | null;
  data_authorized: boolean;
  authorization_date: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersonLinkCandidate {
  id: string;
  full_name: string;
  hint: string;
}

export interface VisitorFollowup {
  id: string;
  visitor_id: string;
  note: string;
  followup_date: string;
  author_id: string | null;
  author_name: string;
  created_at: string;
}

export interface Visitor {
  id: string;
  person_id: string;
  full_name: string;
  residence: string;
  phone: string;
  visit_date: string;
  invited_by: string;
  wants_contact: boolean;
  data_authorized: boolean;
  authorization_date: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  followups?: VisitorFollowup[];
}

export interface Program {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Graduate {
  id: string;
  person_id: string;
  program_id: string;
  full_name: string;
  graduation_date: string;
  photo_path: string | null;
  photo_data_authorized: boolean;
  authorization_date: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  program?: Program;
}

export interface Ministry {
  id: string;
  slug: string;
  name: string;
  description: string;
  requirements_image_path: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MinistryLeader {
  id: string;
  ministry_id: string;
  user_id: string;
  created_at: string;
}

export interface MinistryEnrollment {
  id: string;
  ministry_id: string;
  person_id: string;
  full_name: string;
  photo_path: string | null;
  start_date: string;
  end_date: string | null;
  status: MinistryEnrollmentStatus;
  official_incorporation_date: string | null;
  photo_data_authorized: boolean;
  authorization_date: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  ministry?: Ministry;
}
