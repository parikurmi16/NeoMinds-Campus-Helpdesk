import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AttachmentGallery } from "../components/AttachmentGallery";
import { useAuth } from "../context/AuthContext";
import {
  AISuggestionOut,
  ApiError,
  apiGet,
  apiPost,
  AssignmentOut,
  CATEGORY_OPTIONS,
  ComplaintDetailOut,
  formatShortDate,
  TEAM_OPTIONS,
} from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

type PriorityValue = "high" | "medium" | "low";

const PRIORITY_BADGE: Record<PriorityValue, { label: string; pill: string; dot: string }> = {
  high: { label: "High", pill: "bg-priority-high-container text-on-priority-high-container", dot: "bg-priority-high" },
  medium: { label: "Medium", pill: "bg-priority-medium-container text-on-priority-medium-container", dot: "bg-priority-medium" },
  low: { label: "Low", pill: "bg-priority-low-container text-on-priority-low-container", dot: "bg-priority-low" },
};

export function AITriageReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [complaint, setComplaint] = useState<ComplaintDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [latestSuggestion, setLatestSuggestion] = useState<AISuggestionOut | null>(null);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [manualMode, setManualMode] = useState(false);
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const [category, setCategory] = useState<string>("network");
  const [priority, setPriority] = useState<PriorityValue>("medium");
  const [teamCode, setTeamCode] = useState<string>("network");
  const [nextAction, setNextAction] = useState<string>("");
  const [handoff, setHandoff] = useState<string>("");
  const [editedFields, setEditedFields] = useState<Record<string, boolean>>({});

  function applySuggestion(s: AISuggestionOut) {
    setLatestSuggestion(s);
    if (s.status === "generated") {
      if (s.suggested_category) setCategory(s.suggested_category);
      if (s.suggested_priority) setPriority(s.suggested_priority);
      if (s.suggested_team_code) setTeamCode(s.suggested_team_code);
      if (s.suggested_next_action) setNextAction(s.suggested_next_action);
      if (s.suggested_handoff) setHandoff(s.suggested_handoff);
      setEditedFields({});
      setManualMode(false);
    } else {
      setManualMode(true);
    }
  }

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    apiGet<ComplaintDetailOut>(`/complaints/${id}`)
      .then((res) => {
        if (!active) return;
        setComplaint(res);
        const latest = res.ai_suggestions?.[0] ?? null;
        if (latest) applySuggestion(latest);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof ApiError ? err.message : "Failed to load complaint.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function handleGenerateAi() {
    if (!id || generatingAi) return;
    setGeneratingAi(true);
    setAiError(null);
    try {
      const suggestion = await apiPost<AISuggestionOut>(`/complaints/${id}/ai-triage`);
      applySuggestion(suggestion);
      if (suggestion.manual_routing_required) {
        setAiError(suggestion.failure_reason ?? "AI suggestion unavailable. Please route manually.");
      }
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : "Failed to run AI triage.");
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleConfirmApprove() {
    if (!id || approving) return;
    if (handoff.trim().length < 5) {
      setApproveError("Please provide actionable handoff instructions (at least 5 characters).");
      return;
    }
    setApproving(true);
    setApproveError(null);
    const wasCorrected = Object.values(editedFields).some(Boolean);
    const useAiRef = !manualMode && latestSuggestion?.status === "generated";
    try {
      await apiPost<AssignmentOut>(`/complaints/${id}/approve-assignment`, {
        ai_suggestion_id: useAiRef ? latestSuggestion.id : null,
        team_code: teamCode,
        final_category: category,
        final_priority: priority,
        final_handoff: handoff.trim(),
        was_corrected: wasCorrected,
        is_manual_override: !useAiRef,
      });
      setApproveDialogOpen(false);
      navigate(`/staff/assignments/${id}`);
    } catch (err) {
      setApproveError(err instanceof ApiError ? err.message : "Failed to approve assignment.");
    } finally {
      setApproving(false);
    }
  }

  function markEdited(field: string) {
    setEditedFields((prev) => ({ ...prev, [field]: true }));
  }

  function renderFieldTag(field: string, defaultLabel: string) {
    if (editedFields[field]) {
      return (
        <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant">
          Staff Edited
        </span>
      );
    }
    if (!manualMode && latestSuggestion?.status === "generated") {
      return (
        <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-ai-surface text-on-ai-surface border border-ai-border">
          {defaultLabel}
        </span>
      );
    }
    return null;
  }

  const pStyle = PRIORITY_BADGE[priority];
  const teamLabel = TEAM_OPTIONS.find((t) => t.code === teamCode)?.label ?? teamCode;
  const categoryLabel = CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? category;
  const initials = (user?.full_name ?? "ST")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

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
            aria-current="page"
            className="flex items-center gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container transition-colors duration-state-change"
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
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
                Request Queue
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
              <Link to="/staff/queue" onClick={() => setMobileNavOpen(false)} className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg">
                Request Queue
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          {loading && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant">
              Loading complaint…
            </div>
          )}

          {loadError && (
            <div role="alert" className="bg-light-error-container text-light-on-error-container rounded-md p-gutter-md font-label text-label-md">
              {loadError}
            </div>
          )}

          {!loading && !loadError && complaint && (
            <>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
                      AI-Assisted Triage Review
                    </h1>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ai-surface text-on-ai-surface border border-ai-border font-label">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        auto_awesome
                      </span>
                      <span className="text-label-sm">Pending Staff Approval</span>
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Review the original student complaint on the left, verify or edit AI suggestions on
                    the right, and approve to dispatch.
                  </p>
                </div>

                <Link
                  to="/staff/queue"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change self-start md:self-auto"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_back
                  </span>
                  <span className="font-label text-label-lg">Back to Queue</span>
                </Link>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                {/* LEFT PANEL: Original Student Request */}
                <section aria-labelledby="original-request-heading" className="lg:col-span-5 flex flex-col gap-gutter-md">
                  <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                    <header className="flex items-start justify-between gap-gutter-sm pb-gutter-md border-b border-light-outline-variant">
                      <div className="flex flex-col gap-1">
                        <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                          Original Student Request
                        </span>
                        <h2 id="original-request-heading" className="font-headline text-headline-sm text-light-on-surface text-balance">
                          {complaint.subject}
                        </h2>
                      </div>
                      <span className="font-mono text-mono-sm px-2.5 py-1 rounded bg-light-surface-container text-light-primary tabular-nums shrink-0">
                        {complaint.reference_code}
                      </span>
                    </header>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                      <div className="flex flex-col gap-0.5">
                        <dt className="font-label text-label-sm text-light-on-surface-variant">Submission Date</dt>
                        <dd className="font-title text-title-sm text-light-on-surface tabular-nums">
                          {formatShortDate(complaint.created_at)}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <dt className="font-label text-label-sm text-light-on-surface-variant">Location</dt>
                        <dd className="flex items-center gap-1.5 text-light-on-surface">
                          <span className="material-symbols-outlined text-[16px] text-light-secondary" aria-hidden="true">
                            location_on
                          </span>
                          <span className="font-title text-title-sm">{complaint.location ?? "Not specified"}</span>
                        </dd>
                      </div>
                      <div className="sm:col-span-2 flex flex-col gap-0.5 pt-gutter-xs border-t border-light-outline-variant">
                        <dt className="font-label text-label-sm text-light-on-surface-variant">
                          Student Selected Category
                        </dt>
                        <dd className="font-title text-title-sm text-light-on-surface">
                          {complaint.student_category || "Not specified"}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex flex-col gap-2">
                      <span className="font-label text-label-md text-light-on-surface">
                        Complete Original Complaint Text
                      </span>
                      <div className="p-gutter-md rounded bg-light-surface border border-light-outline-variant">
                        <p className="font-body text-body-md text-light-on-surface text-pretty">
                          {complaint.description}
                        </p>
                      </div>
                    </div>

                    <AttachmentGallery
                      complaintId={complaint.id}
                      attachments={complaint.attachments ?? []}
                    />
                  </article>
                </section>

                {/* RIGHT PANEL: AI Triage Suggestion & Staff Review Controls */}
                <section aria-labelledby="ai-triage-heading" className="lg:col-span-7 flex flex-col gap-gutter-md">
                  <article className="bg-light-surface border-2 border-ai-border rounded-md shadow-sm overflow-hidden flex flex-col">
                    <header className="bg-ai-surface px-gutter-lg py-gutter-md border-b border-ai-border flex flex-wrap items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded bg-ai-accent text-on-ai-accent flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            auto_awesome
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <h2 id="ai-triage-heading" className="font-title text-title-lg text-on-ai-surface">
                            AI Triage Suggestion
                          </h2>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            AI recommendations are <strong>suggestions only</strong> — review and edit before approving.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleGenerateAi}
                          disabled={generatingAi}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-ai-accent text-on-ai-accent font-label text-label-md hover:opacity-90 disabled:opacity-60"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            auto_awesome
                          </span>
                          <span>{generatingAi ? "Generating…" : "Generate AI Suggestion"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setManualMode((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface border border-ai-border text-on-ai-surface hover:bg-light-tertiary-container transition-colors duration-state-change"
                        >
                          <span className="font-label text-label-md">
                            {manualMode ? "Use AI Suggestions" : "Route Manually"}
                          </span>
                        </button>
                      </div>
                    </header>

                    {aiError && (
                      <div className="mx-gutter-lg mt-gutter-lg p-gutter-md rounded bg-priority-medium-container border border-priority-medium text-on-priority-medium-container font-body text-body-sm">
                        {aiError}
                      </div>
                    )}

                    {latestSuggestion?.status === "generated" && latestSuggestion.reasoning && !manualMode && (
                      <div className="mx-gutter-lg mt-gutter-lg p-gutter-md rounded bg-ai-surface border border-ai-border flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-on-ai-surface">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              psychology
                            </span>
                            <span className="font-label text-label-md">AI Reasoning</span>
                          </span>
                          <span className="font-label text-label-sm text-on-ai-surface">
                            {latestSuggestion.model_name}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface text-pretty">
                          {latestSuggestion.reasoning}
                        </p>
                      </div>
                    )}

                    {manualMode && (
                      <div className="mx-gutter-lg mt-gutter-lg p-gutter-md rounded bg-priority-medium-container border border-priority-medium flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-[20px] text-on-priority-medium-container shrink-0" aria-hidden="true">
                          info
                        </span>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-title text-title-sm text-on-priority-medium-container">
                            Manual Routing Mode Active
                          </span>
                          <p className="font-body text-body-sm text-on-priority-medium-container">
                            Select the Category, Priority, Receiving Team, and Handoff Instructions manually below.
                          </p>
                        </div>
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setApproveError(null);
                        setApproveDialogOpen(true);
                      }}
                      className="p-gutter-lg flex flex-col gap-gutter-md"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="triage-category" className="font-label text-label-md text-light-on-surface">
                              Category
                            </label>
                            {renderFieldTag("category", "AI Suggested")}
                          </div>
                          <select
                            id="triage-category"
                            value={category}
                            onChange={(e) => {
                              setCategory(e.target.value);
                              markEdited("category");
                            }}
                            className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                          >
                            {CATEGORY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="triage-priority" className="font-label text-label-md text-light-on-surface">
                              Priority
                            </label>
                            {renderFieldTag("priority", "AI Suggested")}
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              id="triage-priority"
                              value={priority}
                              onChange={(e) => {
                                setPriority(e.target.value as PriorityValue);
                                markEdited("priority");
                              }}
                              className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                            >
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full font-label shrink-0 ${pStyle.pill}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${pStyle.dot}`} aria-hidden="true" />
                              <span className="text-label-sm">{pStyle.label}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="triage-team" className="font-label text-label-md text-light-on-surface">
                            Responsible Receiving Team
                          </label>
                          {renderFieldTag("team", "AI Suggested")}
                        </div>
                        <select
                          id="triage-team"
                          value={teamCode}
                          onChange={(e) => {
                            setTeamCode(e.target.value);
                            markEdited("team");
                          }}
                          className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                        >
                          {TEAM_OPTIONS.map((t) => (
                            <option key={t.code} value={t.code}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="triage-action" className="font-label text-label-md text-light-on-surface">
                            Recommended Next Action
                          </label>
                          {renderFieldTag("action", "AI Suggested")}
                        </div>
                        <textarea
                          id="triage-action"
                          rows={2}
                          value={nextAction}
                          onChange={(e) => {
                            setNextAction(e.target.value);
                            markEdited("action");
                          }}
                          placeholder="Recommended next step for staff..."
                          className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="triage-handoff" className="font-label text-label-md text-light-on-surface">
                            Actionable Handoff Instructions for Receiving Team
                          </label>
                          {renderFieldTag("handoff", "AI Drafted")}
                        </div>
                        <textarea
                          id="triage-handoff"
                          rows={3}
                          required
                          minLength={5}
                          value={handoff}
                          onChange={(e) => {
                            setHandoff(e.target.value);
                            markEdited("handoff");
                          }}
                          placeholder="Tell the receiving team what to check or do..."
                          className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                        />
                      </div>

                      <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label hover:bg-light-secondary transition-colors duration-state-change shadow-sm"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            check_circle
                          </span>
                          <span className="text-label-lg font-label">Approve Assignment</span>
                        </button>
                      </footer>
                    </form>
                  </article>
                </section>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Confirmation Dialog for Assignment Approval */}
      {approveDialogOpen && complaint && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-title"
          className="fixed inset-0 z-50 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
        >
          <div className="bg-light-surface border border-light-outline-variant rounded-md max-w-lg w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    assignment_turned_in
                  </span>
                </div>
                <h3 id="dialog-title" className="font-headline text-headline-sm text-light-on-surface">
                  Confirm Assignment &amp; Dispatch
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setApproveDialogOpen(false)}
                aria-label="Close dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <p className="font-body text-body-md text-light-on-surface-variant">
              You are approving the triage decision for{" "}
              <strong className="text-light-on-surface">{complaint.reference_code}</strong>. This will
              immediately dispatch the request and handoff instructions to the receiving team.
            </p>

            <dl className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <dt className="font-label text-label-md text-light-on-surface-variant">Approved Category</dt>
                <dd className="font-title text-title-sm text-light-on-surface">{categoryLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-label text-label-md text-light-on-surface-variant">Approved Priority</dt>
                <dd className="font-title text-title-sm text-on-priority-high-container">{pStyle.label}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-label text-label-md text-light-on-surface-variant">Receiving Team</dt>
                <dd className="font-title text-title-sm text-light-on-surface">{teamLabel}</dd>
              </div>
            </dl>

            {approveError && (
              <div role="alert" className="p-3 rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
                {approveError}
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setApproveDialogOpen(false)}
                className="px-gutter-md py-2 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-lg hover:bg-light-surface-container"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={approving}
                onClick={handleConfirmApprove}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  send
                </span>
                <span>{approving ? "Dispatching…" : "Confirm & Dispatch"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
