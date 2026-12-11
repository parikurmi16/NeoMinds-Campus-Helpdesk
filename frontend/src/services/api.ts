export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";

const TOKEN_STORAGE_KEY = "campus_helpdesk_access_token";

export interface UserOut {
  id: number;
  full_name: string;
  email: string;
  role: "student" | "staff" | "team";
  team_id: number | null;
  is_active: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: UserOut;
}

export type ComplaintStatus =
  | "new"
  | "triaged"
  | "assigned"
  | "in_progress"
  | "waiting"
  | "resolved";

export interface ComplaintOut {
  id: number;
  reference_code: string;
  student_id: number;
  subject: string;
  student_category?: string | null;
  location: string | null;
  description: string;
  status: ComplaintStatus;
  created_at: string;
  updated_at: string;
}

export interface ComplaintUpdateOut {
  id: number;
  event_type: string;
  visibility: "public" | "internal";
  message: string;
  created_at: string;
}

export interface AISuggestionOut {
  id: number;
  complaint_id: number;
  status: "generated" | "unavailable" | "invalid" | "failed";
  model_name: string;
  suggested_category: string | null;
  suggested_priority: "high" | "medium" | "low" | null;
  suggested_team_id: number | null;
  suggested_team_code: string | null;
  suggested_next_action: string | null;
  suggested_handoff: string | null;
  reasoning: string | null;
  failure_reason: string | null;
  manual_routing_required: boolean;
  created_at: string;
}

export interface AssignmentOut {
  id: number;
  complaint_id: number;
  ai_suggestion_id: number | null;
  team_id: number;
  team_code: string;
  team_name: string;
  approved_by: number;
  final_category: string;
  final_priority: "high" | "medium" | "low";
  final_handoff: string;
  was_corrected: boolean;
  is_manual_override: boolean;
  is_active: boolean;
  approved_at: string;
  ended_at: string | null;
  superseded_by_id: number | null;
}

export interface ComplaintDetailOut extends ComplaintOut {
  updates: ComplaintUpdateOut[];
  ai_suggestions?: AISuggestionOut[];
  attachments?: ComplaintAttachmentOut[];
}

export interface TeamAssignmentDetailOut {
  assignment: AssignmentOut;
  complaint_id: number;
  reference_code: string;
  subject: string;
  student_category?: string | null;
  location: string | null;
  description: string;
  status: ComplaintStatus;
  attachments?: ComplaintAttachmentOut[];
}

export interface StaffOverviewStatsOut {
  total_requests: number;
  weekly_volume: Array<{ day: string; total_received: number; ai_triaged: number }>;
  category_counts: Array<{ category: string; count: number }>;
  priority_mix: { high: number; medium: number; low: number };
}

export interface ComplaintAttachmentOut {
  id: number;
  complaint_id: number;
  original_file_name: string;
  content_type: string;
  file_size: number;
  created_at: string;
}

export async function uploadComplaintAttachments(
  complaintId: number,
  files: File[]
): Promise<ComplaintAttachmentOut[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }

  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/complaints/${complaintId}/attachments`, {
      method: "POST",
      headers,
      body: formData,
    });
  } catch {
    throw new ApiError(0, "Unable to upload attachments. Please check your connection.");
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data && typeof (data as { detail: unknown }).detail === "string"
        ? (data as { detail: string }).detail
        : `Attachment upload failed with status ${response.status}`;
    throw new ApiError(response.status, detail);
  }

  return data as ComplaintAttachmentOut[];
}

export async function fetchAttachmentObjectUrl(
  complaintId: number,
  attachmentId: number
): Promise<string> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(
    `${API_BASE_URL}/complaints/${complaintId}/attachments/${attachmentId}`,
    { method: "GET", headers }
  );
  if (!response.ok) {
    throw new ApiError(response.status, "Unable to load attachment");
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export const TEAM_OPTIONS = [
  { code: "network", label: "Network Services" },
  { code: "facilities", label: "Facilities & Hostel" },
  { code: "accounts", label: "Accounts Office" },
  { code: "student", label: "Student Services" },
  { code: "labs", label: "Lab Support" },
  { code: "exams", label: "Exam Cell" },
] as const;

export const CATEGORY_OPTIONS = [
  { value: "network", label: "Network" },
  { value: "residence", label: "Hostel & Mess" },
  { value: "accounts", label: "Accounts" },
  { value: "student", label: "Student Office" },
  { value: "lab", label: "Labs" },
  { value: "exams", label: "Exams" },
  { value: "other", label: "Other" },
] as const;

export interface PaginatedComplaintsOut {
  items: ComplaintOut[];
  total: number;
  page: number;
  page_size: number;
}

export const STATUS_DISPLAY: Record<ComplaintStatus, { label: string; badgeClass: string }> = {
  new: { label: "New", badgeClass: "bg-light-surface-container text-light-on-surface" },
  triaged: { label: "Triaged", badgeClass: "bg-ai-surface text-on-ai-surface" },
  assigned: { label: "Assigned", badgeClass: "bg-status-info-container text-on-status-info-container" },
  in_progress: { label: "In Progress", badgeClass: "bg-priority-medium-container text-on-priority-medium-container" },
  waiting: { label: "Waiting", badgeClass: "bg-light-surface-container text-light-on-surface-variant" },
  resolved: { label: "Resolved", badgeClass: "bg-priority-low-container text-on-priority-low-container" },
};

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Unable to reach the server. Please check your connection.");
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const detail =
      data && typeof data === "object" && "detail" in data && typeof (data as { detail: unknown }).detail === "string"
        ? (data as { detail: string }).detail
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, detail);
  }

  return data as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

export function apiPost<T, B = unknown>(path: string, body?: B): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export interface TeamNotificationOut {
  id: number;
  team_id: number;
  complaint_id: number;
  complaint_subject: string;
  priority: string;
  location: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
}
