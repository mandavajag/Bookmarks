export type AccountStatus = 'pending' | 'approved' | 'rejected';

export interface AuthUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  display_name: string;
  status: AccountStatus;
  is_admin: boolean;
  email?: string | null;
}

export interface Bookmark {
  id: number;
  url: string;
  title: string;
  notes: string;
  host: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface AdminUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string | null;
  status: AccountStatus;
  is_admin: boolean;
  created_at: string;
}

export interface StatusCounts {
  pending: number;
  approved: number;
  rejected: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  httpStatus?: number;
}
