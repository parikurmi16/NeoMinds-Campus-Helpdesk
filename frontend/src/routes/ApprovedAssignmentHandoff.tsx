import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiGet,
  apiPost,
  AssignmentOut,
  ComplaintDetailOut,
  formatShortDate,
  STATUS_DISPLAY,
  TEAM_OPTIONS,
} from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

export function ApprovedAssignmentHandoff() {
  const { id } = useParams<{ id: string }>();
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [complaint, setComplaint] = useState<ComplaintDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reassignOpen, setReassignOpen] = useState(false);
  const [newTeamCode, setNewTeamCode] = useState<string>("network");
  const [newHandoff, setNewHandoff] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [reassigning, setReassigning] = useState(false);
  const [reassignError, setReassignError] = useState<string | null>(null);

  const [updateMsg, setUpdateMsg] = useState("");
  const [updateVis, setUpdateVis] = useState<"public" | "internal">("public");
  const [sendingUpdate, setSendingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);

  const fetchDetail = useCallback(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    apiGet<ComplaintDetailOut>(`/complaints/${id}`)
      .then((res) => setComplaint(res))
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Failed to load assignment details.");
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  async function handleReassign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!id || reassigning) return;
    setReassigning(true);
    setReassignError(null);
    try {
      await apiPost<AssignmentOut>(`/complaints/${id}/reassign`, {
        team_code: newTeamCode,
        final_handoff: newHandoff.trim(),
        reason: reassignReason.trim() || null,
      });
      setReassignOpen(false);
      setNewHandoff("");
      setReassignReason("");
      fetchDetail();
    } catch (err) {
      setReassignError(err instanceof ApiError ? err.message : "Failed to reassign complaint.");
    } finally {
      setReassigning(false);
    }
  }

  async function handleSendUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!id || sendingUpdate) return;
    const trimmed = updateMsg.trim();
    if (trimmed.length < 2) {
      setUpdateError("Please enter an update message.");
      return;
    }
    setSendingUpdate(true);
    setUpdateError(null);
    setUpdateSuccess(null);
    try {
      await apiPost(`/complaints/${id}/updates`, {
        message: trimmed,
        visibility: updateVis,
      });
      setUpdateMsg("");
      setUpdateSuccess("Update posted.");
      fetchDetail();
    } catch (err) {
      setUpdateError(err instanceof ApiError ? err.message : "Failed to post update.");
    } finally {
      setSendingUpdate(false);
    }
  }

  const initials = (user?.full_name ?? "ST")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const statusInfo = complaint
    ? STATUS_DISPLAY[complaint.status] ?? {
        label: complaint.status,
        badgeClass: "bg-light-surface-container text-light-on-surface",
      }
    : null;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-background text-light-on-background font-body">
      {/* Persistent Staff Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-light-surface border-r border-light-outline-variant min-h-screen shrink-0">
        <div className="p-gutter-lg border-b border-light-outline-variant flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              support_agent
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">
              Campus Helpdesk
            </span>
            <span className="font-label text-label-sm text-light-secondary">
              Staff Workspace
            </span>
          </div>
        </div>

        <nav aria-label="Staff navigation" className="flex-1 p-gutter-md flex flex-col gap-1">
          <Link
            to="/staff"
            className="flex items-center gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              dashboard
            </span>
            <span className="font-label text-label-lg">Overview</span>
          </Link>
          <Link
            to="/staff/queue"
            className="flex items-center gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              inbox
            </span>
            <span className="font-label text-label-lg">Request Queue</span>
          </Link>
        </nav>

        <div className="p-gutter-md border-t border-light-outline-variant flex flex-col gap-2">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="font-label text-label-md">{initials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-sm text-light-on-surface truncate">
                {user?.full_name ?? "Staff"}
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
            <nav aria-label="Breadcrumb" className="flex items-center gap-2">
              <Link
                to="/staff/queue"
                className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
              >
                Assigned Requests
              </Link>
              <span className="material-symbols-outlined text-[16px] text-light-outline" aria-hidden="true">
                chevron_right
              </span>
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                {complaint?.reference_code ?? `#${id}`}
              </span>
            </nav>
          </div>
        </header>

        {mobileNavOpen && (
          <div className="lg:hidden bg-light-surface border-b border-light-outline-variant p-gutter-md relative z-10">
            <nav aria-label="Mobile staff navigation" className="flex flex-col gap-1">
              <Link to="/staff" onClick={() => setMobileNavOpen(false)} className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg">
                Overview
              </Link>
              <Link to="/staff/queue" onClick={() => setMobileNavOpen(false)} className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg">
                Request Queue
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          {loading && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant">
              Loading assignment…
            </div>
          )}

          {error && (
            <div role="alert" className="bg-light-error-container text-light-on-error-container rounded-md p-gutter-md font-label text-label-md">
              {error}
            </div>
          )}

          {!loading && !error && complaint && statusInfo && (
            <>
              <div className="bg-priority-low-container border border-priority-low rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                <div className="flex items-start sm:items-center gap-3">
                  <span
                    className="material-symbols-outlined text-[22px] text-on-priority-low-container shrink-0"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                  <div className="flex flex-col">
                    <span className="font-title text-title-md text-on-priority-low-container">
                      Assignment Approved &amp; Dispatched
                    </span>
                    <span className="font-body text-body-sm text-on-priority-low-container">
                      {complaint.reference_code} • Status: {statusInfo.label}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReassignOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary"
                  >
                    Reassign Team
                  </button>
                  <Link
                    to="/staff/queue"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                  >
                    Return to Queue
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <div className="lg:col-span-7 flex flex-col gap-gutter-md">
                  <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                    <header className="flex items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        {complaint.subject}
                      </h2>
                      <span className={`font-label text-label-sm px-2.5 py-1 rounded-full ${statusInfo.badgeClass}`}>
                        {statusInfo.label}
                      </span>
                    </header>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Original Student Complaint ({complaint.location ?? "Location not specified"})
                      </span>
                      <p className="font-body text-body-md text-light-on-surface text-pretty bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                        {complaint.description}
                      </p>
                    </div>
                  </article>

                  <form
                    onSubmit={handleSendUpdate}
                    className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
                  >
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Send Update to Student
                    </h3>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">Visibility</span>
                      <select
                        value={updateVis}
                        onChange={(e) => setUpdateVis(e.target.value as "public" | "internal")}
                        className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
                      >
                        <option value="public">Public (Visible to student)</option>
                        <option value="internal">Internal (Staff &amp; team only)</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">Message</span>
                      <textarea
                        rows={3}
                        required
                        minLength={2}
                        value={updateMsg}
                        onChange={(e) => setUpdateMsg(e.target.value)}
                        placeholder="Write an official status update for the student..."
                        className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
                      />
                    </label>
                    {updateError && (
                      <div role="alert" className="p-3 rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
                        {updateError}
                      </div>
                    )}
                    {updateSuccess && (
                      <div className="p-3 rounded bg-priority-low-container border border-priority-low text-on-priority-low-container font-label text-label-md">
                        {updateSuccess}
                      </div>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sendingUpdate}
                        className="px-gutter-md py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary disabled:opacity-60"
                      >
                        {sendingUpdate ? "Sending…" : "Send Update"}
                      </button>
                    </div>
                  </form>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-gutter-md">
                  <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                    <header className="pb-gutter-sm border-b border-light-outline-variant">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        Assignment &amp; Routing Timeline
                      </h2>
                    </header>

                    {complaint.updates.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        No updates recorded yet.
                      </p>
                    ) : (
                      <ol className="flex flex-col gap-gutter-md">
                        {complaint.updates.map((upd) => (
                          <li key={upd.id} className="flex items-start gap-3">
                            <div className="w-7 h-7 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0 mt-0.5">
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                {upd.event_type === "reassignment" ? "swap_horiz" : "done"}
                              </span>
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <span className="font-title text-title-sm text-light-on-surface">
                                {upd.message}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                {formatShortDate(upd.created_at)} • {upd.visibility}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </article>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {reassignOpen && complaint && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reassign-title"
          className="fixed inset-0 z-50 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
        >
          <form
            onSubmit={handleReassign}
            className="bg-light-surface border border-light-outline-variant rounded-md max-w-lg w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
          >
            <h3 id="reassign-title" className="font-headline text-headline-sm text-light-on-surface">
              Reassign {complaint.reference_code}
            </h3>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">New Receiving Team</span>
              <select
                value={newTeamCode}
                onChange={(e) => setNewTeamCode(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
              >
                {TEAM_OPTIONS.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Updated Handoff Instructions</span>
              <textarea
                rows={3}
                required
                minLength={5}
                value={newHandoff}
                onChange={(e) => setNewHandoff(e.target.value)}
                placeholder="Tell the new receiving team what to do..."
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Reassignment Reason</span>
              <input
                type="text"
                required
                value={reassignReason}
                onChange={(e) => setReassignReason(e.target.value)}
                placeholder="Why is this being reassigned?"
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
              />
            </label>

            {reassignError && (
              <div role="alert" className="p-3 rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
                {reassignError}
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setReassignOpen(false)}
                className="px-gutter-md py-2 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reassigning}
                className="px-gutter-md py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-60"
              >
                {reassigning ? "Reassigning…" : "Confirm Reassignment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
