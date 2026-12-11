import { FormEvent, useCallback, useEffect, useState } from "react";
import { AttachmentGallery } from "../components/AttachmentGallery";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiGet,
  apiPost,
  ComplaintStatus,
  ComplaintUpdateOut,
  formatShortDate,
  STATUS_DISPLAY,
  TeamAssignmentDetailOut,
  TeamNotificationOut,
} from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

const ALLOWED_TRANSITIONS: Record<string, Array<{ value: "in_progress" | "waiting" | "resolved"; label: string }>> = {
  assigned: [
    { value: "in_progress", label: "In Progress" },
    { value: "waiting", label: "Waiting" },
    { value: "resolved", label: "Resolved" },
  ],
  in_progress: [
    { value: "waiting", label: "Waiting" },
    { value: "resolved", label: "Resolved" },
  ],
  waiting: [
    { value: "in_progress", label: "In Progress" },
    { value: "resolved", label: "Resolved" },
  ],
  resolved: [],
};

const PRIORITY_BADGE: Record<"high" | "medium" | "low", { label: string; pill: string; dot: string }> = {
  high: { label: "High", pill: "bg-priority-high-container text-on-priority-high-container", dot: "bg-priority-high" },
  medium: { label: "Medium", pill: "bg-priority-medium-container text-on-priority-medium-container", dot: "bg-priority-medium" },
  low: { label: "Low", pill: "bg-priority-low-container text-on-priority-low-container", dot: "bg-priority-low" },
};

export function TeamDashboard() {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [assignments, setAssignments] = useState<TeamAssignmentDetailOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);

  const [message, setMessage] = useState("");
  const [visibility, setVisibility] = useState<"public" | "internal">("public");
  const [newStatus, setNewStatus] = useState<"" | "in_progress" | "waiting" | "resolved">("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<TeamNotificationOut[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  const fetchNotifications = useCallback(() => {
    setNotifLoading(true);
    setNotifError(null);
    apiGet<TeamNotificationOut[]>("/team/notifications")
      .then((res) => setNotifications(res))
      .catch((err) => {
        setNotifError(err instanceof ApiError ? err.message : "Failed to load notifications.");
      })
      .finally(() => setNotifLoading(false));
  }, []);

  const fetchAssignments = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    apiGet<TeamAssignmentDetailOut[]>("/team/assignments")
      .then((res) => {
        setAssignments(res);
        setSelectedComplaintId((prev) =>
          prev && res.some((item) => item.complaint_id === prev)
            ? prev
            : res[0]?.complaint_id ?? null
        );
      })
      .catch((err) => {
        setLoadError(err instanceof ApiError ? err.message : "Failed to load team assignments.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchAssignments();
    fetchNotifications();
  }, [fetchAssignments, fetchNotifications]);

  async function handleNotificationClick(notif: TeamNotificationOut) {
    setSelectedComplaintId(notif.complaint_id);
    setNotifOpen(false);
    if (!notif.is_read) {
      try {
        const updated = await apiPost<TeamNotificationOut>(`/team/notifications/${notif.id}/read`);
        setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      } catch {
        // Non-blocking
      }
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const selected =
    assignments.find((a) => a.complaint_id === selectedComplaintId) ?? assignments[0] ?? null;

  const allowedNext = selected ? ALLOWED_TRANSITIONS[selected.status] ?? [] : [];
  const isResolved = selected?.status === "resolved";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || submitting || isResolved) return;

    const trimmed = message.trim();
    if (trimmed.length < 2) {
      setSubmitError("Please enter a work note (at least 2 characters).");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setFeedback(null);
    try {
      await apiPost<
        ComplaintUpdateOut,
        { message: string; visibility: "public" | "internal"; new_status: string | null }
      >(`/team/assignments/${selected.complaint_id}/updates`, {
        message: trimmed,
        visibility,
        new_status: newStatus || null,
      });
      setMessage("");
      setNewStatus("");
      setFeedback("Work update recorded.");
      fetchAssignments();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Failed to record work update.");
    } finally {
      setSubmitting(false);
    }
  }

  const initials = (user?.full_name ?? "TM")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-background text-light-on-background font-body">
      {/* Persistent Team Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-light-surface border-r border-light-outline-variant min-h-screen shrink-0">
        <div className="p-gutter-lg border-b border-light-outline-variant flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              engineering
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">
              Campus Helpdesk
            </span>
            <span className="font-label text-label-sm text-light-secondary">
              Team Workspace
            </span>
          </div>
        </div>

        <nav aria-label="Team navigation" className="flex-1 p-gutter-md flex flex-col gap-1">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container">
            <span className="flex items-center gap-3">
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                assignment_turned_in
              </span>
              <span className="font-label text-label-lg">Assigned Work</span>
            </span>
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm tabular-nums">
              {assignments.length}
            </span>
          </div>
        </nav>

        <div className="p-gutter-md border-t border-light-outline-variant flex flex-col gap-2">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-light-secondary text-light-on-secondary flex items-center justify-center shrink-0">
              <span className="font-label text-label-md">{initials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-sm text-light-on-surface truncate">
                {user?.full_name ?? "Team Member"}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                {user?.email}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container font-label text-label-md text-left"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        <img
          src={CAMPUS_HERO_IMAGE}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.18]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-light-background/80 via-light-background/60 to-light-primary-container/50"
        />

        <header className="bg-light-surface border-b border-light-outline-variant px-gutter-lg py-3.5 flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </button>
            <span className="font-title text-title-md text-light-on-surface">
              Receiving Team Queue
            </span>
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Team notifications"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                notifications
              </span>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-priority-high text-on-priority-high font-label text-[10px] flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-11 w-80 max-w-[90vw] bg-light-surface border border-light-outline-variant rounded-md shadow-lg z-30 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-light-outline-variant">
                  <span className="font-title text-title-sm text-light-on-surface">
                    Notifications ({unreadCount} unread)
                  </span>
                  <button
                    type="button"
                    onClick={fetchNotifications}
                    className="font-label text-label-sm text-light-secondary hover:underline"
                  >
                    Refresh
                  </button>
                </div>

                {notifLoading && (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-2">
                    Loading notifications…
                  </p>
                )}

                {notifError && (
                  <p className="font-body text-body-sm text-light-error py-2">{notifError}</p>
                )}

                {!notifLoading && !notifError && notifications.length === 0 && (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-2">
                    No notifications yet.
                  </p>
                )}

                {!notifLoading && !notifError && notifications.length > 0 && (
                  <div className="max-h-72 overflow-y-auto divide-y divide-light-outline-variant">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleNotificationClick(n)}
                        className={`w-full text-left py-2 px-1.5 flex flex-col gap-0.5 hover:bg-light-surface-container-low ${
                          n.is_read ? "opacity-70" : "font-medium"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title text-title-sm text-light-on-surface truncate">
                            {n.complaint_subject}
                          </span>
                          {!n.is_read && (
                            <span className="w-2 h-2 rounded-full bg-light-secondary shrink-0" />
                          )}
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {n.message}
                        </span>
                        <span className="font-body text-[11px] text-light-outline">
                          {formatShortDate(n.created_at)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant font-label text-label-md"
            >
              Sign out
            </button>
          </div>
        </header>

        {mobileNavOpen && (
          <div className="lg:hidden bg-light-surface border-b border-light-outline-variant p-gutter-md relative z-10">
            <nav aria-label="Mobile team navigation" className="flex flex-col gap-1">
              <span className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg">
                Assigned Work ({assignments.length})
              </span>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
              Assigned Complaints &amp; Handoffs
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Review approved handoff instructions, update complaint status, and record work notes.
            </p>
          </div>

          {loading && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant">
              Loading assigned complaints…
            </div>
          )}

          {loadError && (
            <div role="alert" className="bg-light-error-container text-light-on-error-container rounded-md p-gutter-md font-label text-label-md">
              {loadError}
            </div>
          )}

          {!loading && !loadError && assignments.length === 0 && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
                assignment_turned_in
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface">
                No active assignments
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Complaints assigned to your team by helpdesk staff will appear here.
              </p>
            </div>
          )}

          {!loading && !loadError && selected && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              {/* Assigned Complaints List */}
              <div className="lg:col-span-5 bg-light-surface border border-light-outline-variant rounded-md shadow-sm divide-y divide-light-outline-variant overflow-hidden">
                {assignments.map((item) => {
                  const isSelected = item.complaint_id === selected.complaint_id;
                  const itemStatus = STATUS_DISPLAY[item.status as ComplaintStatus] ?? {
                    label: item.status,
                    badgeClass: "bg-light-surface-container text-light-on-surface",
                  };
                  const pKey = item.assignment.final_priority as "high" | "medium" | "low";
                  const itemPriority = PRIORITY_BADGE[pKey] ?? PRIORITY_BADGE.medium;

                  return (
                    <button
                      key={item.complaint_id}
                      type="button"
                      onClick={() => {
                        setSelectedComplaintId(item.complaint_id);
                        setFeedback(null);
                        setSubmitError(null);
                        setNewStatus("");
                      }}
                      className={`w-full text-left p-gutter-md flex flex-col gap-2 transition-colors duration-state-change ${
                        isSelected
                          ? "bg-light-surface-container-low"
                          : "hover:bg-light-surface-container-low"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                          {item.reference_code}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm ${itemPriority.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${itemPriority.dot}`} aria-hidden="true" />
                            {itemPriority.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${itemStatus.badgeClass}`}>
                            {itemStatus.label}
                          </span>
                        </div>
                      </div>
                      <span className="font-title text-title-sm text-light-on-surface">
                        {item.subject}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {item.assignment.final_category}
                        {item.location ? ` • ${item.location}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Complaint Detail & Work Update Form */}
              <section
                aria-label="Assigned complaint details"
                className="lg:col-span-7 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
              >
                <header className="flex flex-wrap items-start justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                        {selected.reference_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                          (PRIORITY_BADGE[selected.assignment.final_priority as "high" | "medium" | "low"] ?? PRIORITY_BADGE.medium).pill
                        }`}
                      >
                        {(PRIORITY_BADGE[selected.assignment.final_priority as "high" | "medium" | "low"] ?? PRIORITY_BADGE.medium).label}
                      </span>
                    </div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      {selected.subject}
                    </h2>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {selected.assignment.final_category}
                      {selected.location ? ` • ${selected.location}` : ""}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                      (STATUS_DISPLAY[selected.status as ComplaintStatus] ?? { badgeClass: "bg-light-surface-container text-light-on-surface" }).badgeClass
                    }`}
                  >
                    {(STATUS_DISPLAY[selected.status as ComplaintStatus] ?? { label: selected.status }).label}
                  </span>
                </header>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Original Student Description
                  </span>
                  <p className="font-body text-body-md text-light-on-surface bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                    {selected.description}
                  </p>
                </div>

                <AttachmentGallery
                  complaintId={selected.complaint_id}
                  attachments={selected.attachments ?? []}
                />

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Approved Handoff Instructions
                  </span>
                  <p className="font-body text-body-md text-light-on-surface bg-light-primary-container/40 p-gutter-md rounded border border-light-outline-variant">
                    {selected.assignment.final_handoff}
                  </p>
                </div>

                {isResolved ? (
                  <div className="p-3 rounded bg-priority-low-container border border-priority-low text-on-priority-low-container font-label text-label-md">
                    This complaint is marked as Resolved. No further status transitions are allowed.
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmit}
                    className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-md"
                  >
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Record Work Update
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-light-on-surface">
                          Update Status (optional)
                        </span>
                        <select
                          value={newStatus}
                          onChange={(e) =>
                            setNewStatus(e.target.value as "" | "in_progress" | "waiting" | "resolved")
                          }
                          className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                        >
                          <option value="">Keep current status</option>
                          {allowedNext.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-light-on-surface">
                          Visibility
                        </span>
                        <select
                          value={visibility}
                          onChange={(e) => setVisibility(e.target.value as "public" | "internal")}
                          className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                        >
                          <option value="public">Public (Visible to student)</option>
                          <option value="internal">Internal (Staff &amp; team only)</option>
                        </select>
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        Work Note
                      </span>
                      <textarea
                        rows={3}
                        required
                        minLength={2}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Describe the action taken or next steps..."
                        className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                      />
                    </label>

                    {submitError && (
                      <div role="alert" className="p-3 rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
                        {submitError}
                      </div>
                    )}

                    {feedback && (
                      <div className="p-3 rounded bg-priority-low-container border border-priority-low text-on-priority-low-container font-label text-label-md">
                        {feedback}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary transition-colors duration-state-change shadow-sm disabled:opacity-60"
                      >
                        {submitting ? "Submitting…" : "Submit Update"}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
