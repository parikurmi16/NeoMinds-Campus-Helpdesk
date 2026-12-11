import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiGet,
  CATEGORY_OPTIONS,
  ComplaintOut,
  formatShortDate,
  PaginatedComplaintsOut,
  StaffOverviewStatsOut,
  STATUS_DISPLAY,
} from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

export function StaffOverview() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [complaints, setComplaints] = useState<ComplaintOut[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [stats, setStats] = useState<StaffOverviewStatsOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiGet<PaginatedComplaintsOut>("/complaints?page=1&page_size=50"),
      apiGet<StaffOverviewStatsOut>("/complaints/staff/overview-stats"),
    ])
      .then(([listRes, statsRes]) => {
        if (!active) return;
        setComplaints(listRes.items);
        setTotalCount(listRes.total);
        setStats(statsRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Failed to load overview data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const newCount = complaints.filter((c) => c.status === "new").length;
  const assignedCount = complaints.filter((c) => c.status === "assigned" || c.status === "in_progress").length;
  const resolvedCount = complaints.filter((c) => c.status === "resolved").length;
  const pendingQueue = complaints.filter((c) => c.status === "new" || c.status === "triaged").slice(0, 5);
  const nextTriageId = pendingQueue[0]?.id ?? complaints[0]?.id;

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
            aria-current="page"
            className="flex items-center gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container transition-colors duration-state-change"
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              dashboard
            </span>
            <span className="font-label text-label-lg">Overview</span>
          </Link>
          <Link
            to="/staff/queue"
            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                inbox
              </span>
              <span className="font-label text-label-lg">Request Queue</span>
            </span>
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary font-label tabular-nums">
              <span className="text-label-sm">{totalCount}</span>
            </span>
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
            <span className="font-title text-title-md text-light-on-surface">Triage Overview</span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant font-label text-label-md"
          >
            Sign out
          </button>
        </header>

        {mobileNavOpen && (
          <div className="lg:hidden bg-light-surface border-b border-light-outline-variant p-gutter-md relative z-10">
            <nav aria-label="Mobile staff navigation" className="flex flex-col gap-1">
              <Link
                to="/staff"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
              >
                Overview
              </Link>
              <Link
                to="/staff/queue"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg"
              >
                Request Queue ({totalCount})
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
                Helpdesk Operations Overview
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Monitor incoming student complaints and route them to campus teams.
              </p>
            </div>
            {nextTriageId && (
              <Link
                to={`/staff/triage/${nextTriageId}`}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-light-primary text-light-on-primary font-label hover:bg-light-secondary transition-colors duration-state-change shadow-sm shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span className="text-label-lg font-label">Review Next AI Triage</span>
              </Link>
            )}
          </div>

          {loading && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant font-body text-body-md">
              Loading overview…
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="bg-light-error-container text-light-on-error-container rounded-md p-gutter-md font-label text-label-md"
            >
              {error}
            </div>
          )}

          {!loading && !error && (
            <>
              {/* Glanceable Metric Cards computed from API data */}
              <section
                aria-label="Key metrics"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
              >
                <article className="bg-ai-surface border border-ai-border rounded-md p-gutter-md flex flex-col justify-between gap-2">
                  <span className="font-label text-label-md text-on-ai-surface">New / Pending</span>
                  <span className="font-headline text-headline-md text-on-ai-surface tabular-nums">
                    {newCount}
                  </span>
                </article>
                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-2 shadow-sm">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Total Complaints
                  </span>
                  <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    {totalCount}
                  </span>
                </article>
                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-2 shadow-sm">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Assigned / In Progress
                  </span>
                  <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    {assignedCount}
                  </span>
                </article>
                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-2 shadow-sm">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Resolved
                  </span>
                  <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    {resolvedCount}
                  </span>
                </article>
              </section>

              {/* Analytics Graphs Row */}
              {stats && (
                <section
                  aria-label="Helpdesk analytics graphs"
                  className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch"
                >
                  {/* Weekly Complaint Volume & AI Triage Chart */}
                  <article className="lg:col-span-7 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
                    <header className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <h2 className="font-headline text-headline-sm text-light-on-surface">
                          Weekly Complaint Volume &amp; AI Triage
                        </h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Incoming student requests vs. AI-triaged requests (Last 7 days)
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-light-primary" aria-hidden="true" />
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            Total Received
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-light-secondary" aria-hidden="true" />
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            AI-Triaged
                          </span>
                        </span>
                      </div>
                    </header>

                    <div className="w-full pt-2">
                      {(() => {
                        const maxVal = Math.max(
                          4,
                          ...stats.weekly_volume.map((d) => Math.max(d.total_received, d.ai_triaged))
                        );
                        return (
                          <svg
                            viewBox="0 0 560 210"
                            className="w-full h-auto"
                            role="img"
                            aria-label="Bar chart showing daily complaint volume and AI-triaged requests"
                          >
                            <line x1="36" y1="20" x2="545" y2="20" stroke="#E5DFD7" strokeDasharray="3 3" />
                            <line x1="36" y1="65" x2="545" y2="65" stroke="#E5DFD7" strokeDasharray="3 3" />
                            <line x1="36" y1="110" x2="545" y2="110" stroke="#E5DFD7" strokeDasharray="3 3" />
                            <line x1="36" y1="155" x2="545" y2="155" stroke="#E5DFD7" strokeDasharray="3 3" />
                            <line x1="36" y1="180" x2="545" y2="180" stroke="#E5DFD7" strokeWidth="1.5" />

                            <text x="28" y="24" textAnchor="end" fill="#564D47" fontSize="11">{maxVal}</text>
                            <text x="28" y="104" textAnchor="end" fill="#564D47" fontSize="11">{Math.round(maxVal / 2)}</text>
                            <text x="28" y="184" textAnchor="end" fill="#564D47" fontSize="11">0</text>

                            {stats.weekly_volume.map((d, idx) => {
                              const xBase = 55 + idx * 70;
                              const hTotal = Math.round((d.total_received / maxVal) * 160);
                              const hAi = Math.round((d.ai_triaged / maxVal) * 160);
                              return (
                                <g key={d.day + idx}>
                                  <rect x={xBase} y={180 - hTotal} width="18" height={hTotal} rx="4" fill="#0F5132" />
                                  <rect x={xBase + 21} y={180 - hAi} width="18" height={hAi} rx="4" fill="#1D4ED8" />
                                  <text x={xBase + 19} y="198" textAnchor="middle" fill="#404942" fontSize="11">
                                    {d.day}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        );
                      })()}
                    </div>
                  </article>

                  {/* Category Breakdown Donut & Priority Distribution */}
                  <article className="lg:col-span-5 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
                    <header className="flex flex-col gap-0.5">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        Complaints by Category &amp; Priority
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {stats.total_requests} total requests in system
                      </p>
                    </header>

                    {(() => {
                      const palette = ["#0F5132", "#1D4ED8", "#6D28D9", "#2563EB", "#16A34A", "#D97706", "#707971"];
                      const totalAssigned = stats.category_counts.reduce((acc, c) => acc + c.count, 0);
                      const circumference = 2 * Math.PI * 44;
                      let offset = 0;

                      const totalPrio = stats.priority_mix.high + stats.priority_mix.medium + stats.priority_mix.low;
                      const pctHigh = totalPrio ? Math.round((stats.priority_mix.high / totalPrio) * 100) : 0;
                      const pctMed = totalPrio ? Math.round((stats.priority_mix.medium / totalPrio) * 100) : 0;
                      const pctLow = totalPrio ? Math.max(0, 100 - pctHigh - pctMed) : 0;

                      return (
                        <>
                          <div className="flex flex-col sm:flex-row items-center gap-gutter-md">
                            <div className="w-36 h-36 shrink-0">
                              <svg viewBox="0 0 120 120" className="w-full h-full" role="img" aria-label="Donut chart of assigned complaints by category">
                                <circle cx="60" cy="60" r="44" fill="none" stroke="#E8F2EE" strokeWidth="18" />
                                {totalAssigned > 0 &&
                                  stats.category_counts.map((item, idx) => {
                                    const seg = (item.count / totalAssigned) * circumference;
                                    const currentOffset = offset;
                                    offset += seg;
                                    return (
                                      <circle
                                        key={item.category}
                                        cx="60"
                                        cy="60"
                                        r="44"
                                        fill="none"
                                        stroke={palette[idx % palette.length]}
                                        strokeWidth="18"
                                        strokeDasharray={`${seg} ${circumference}`}
                                        strokeDashoffset={-currentOffset}
                                        transform="rotate(-90 60 60)"
                                      />
                                    );
                                  })}
                                <text x="60" y="57" textAnchor="middle" fill="#111E1B" fontSize="16" fontWeight="700">
                                  {totalAssigned}
                                </text>
                                <text x="60" y="72" textAnchor="middle" fill="#404942" fontSize="10">
                                  Assigned
                                </text>
                              </svg>
                            </div>

                            {stats.category_counts.length === 0 ? (
                              <p className="font-body text-body-sm text-light-on-surface-variant">
                                No approved assignments yet.
                              </p>
                            ) : (
                              <ul className="flex-1 w-full flex flex-col gap-2">
                                {stats.category_counts.map((item, idx) => {
                                  const label =
                                    CATEGORY_OPTIONS.find((c) => c.value === item.category)?.label ??
                                    item.category;
                                  const pct = totalAssigned ? Math.round((item.count / totalAssigned) * 100) : 0;
                                  return (
                                    <li key={item.category} className="flex items-center justify-between gap-2">
                                      <span className="flex items-center gap-2">
                                        <span
                                          className="w-2.5 h-2.5 rounded-full shrink-0"
                                          style={{ backgroundColor: palette[idx % palette.length] }}
                                          aria-hidden="true"
                                        />
                                        <span className="font-body text-body-sm text-light-on-surface">
                                          {label}
                                        </span>
                                      </span>
                                      <span className="font-label text-label-sm text-light-on-surface tabular-nums">
                                        {pct}% ({item.count})
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>

                          <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-label text-label-md text-light-on-surface-variant">
                                Priority Mix
                              </span>
                              <div className="flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                                <button
                                  type="button"
                                  onClick={() => navigate("/staff/queue?priority=high")}
                                  aria-label="Filter queue by High priority"
                                  className="cursor-pointer hover:text-priority-high hover:underline focus:outline-none"
                                >
                                  {pctHigh}% High
                                </button>
                                <span aria-hidden="true">•</span>
                                <button
                                  type="button"
                                  onClick={() => navigate("/staff/queue?priority=medium")}
                                  aria-label="Filter queue by Medium priority"
                                  className="cursor-pointer hover:text-priority-medium hover:underline focus:outline-none"
                                >
                                  {pctMed}% Med
                                </button>
                                <span aria-hidden="true">•</span>
                                <button
                                  type="button"
                                  onClick={() => navigate("/staff/queue?priority=low")}
                                  aria-label="Filter queue by Low priority"
                                  className="cursor-pointer hover:text-priority-low hover:underline focus:outline-none"
                                >
                                  {pctLow}% Low
                                </button>
                              </div>
                            </div>
                            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-light-surface-container">
                              <button
                                type="button"
                                onClick={() => navigate("/staff/queue?priority=high")}
                                aria-label="Filter queue by High priority"
                                title={`High: ${pctHigh}%`}
                                className="bg-priority-high h-full cursor-pointer hover:opacity-80 transition-opacity focus:outline-none"
                                style={{ width: `${pctHigh}%` }}
                              />
                              <button
                                type="button"
                                onClick={() => navigate("/staff/queue?priority=medium")}
                                aria-label="Filter queue by Medium priority"
                                title={`Medium: ${pctMed}%`}
                                className="bg-priority-medium h-full cursor-pointer hover:opacity-80 transition-opacity focus:outline-none"
                                style={{ width: `${pctMed}%` }}
                              />
                              <button
                                type="button"
                                onClick={() => navigate("/staff/queue?priority=low")}
                                aria-label="Filter queue by Low priority"
                                title={`Low: ${pctLow}%`}
                                className="bg-priority-low h-full cursor-pointer hover:opacity-80 transition-opacity focus:outline-none"
                                style={{ width: `${pctLow}%` }}
                              />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </article>
                </section>
              )}

              {/* Pending Triage Queue */}
              <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Pending Triage Queue
                  </h2>
                  <Link
                    to="/staff/queue"
                    className="font-label text-label-md text-light-secondary hover:underline"
                  >
                    View full queue
                  </Link>
                </div>

                {pendingQueue.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    No new complaints awaiting triage.
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-light-outline-variant">
                    {pendingQueue.map((item) => {
                      const s = STATUS_DISPLAY[item.status] ?? {
                        label: item.status,
                        badgeClass: "bg-light-surface-container text-light-on-surface",
                      };
                      return (
                        <div
                          key={item.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                                {item.reference_code}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${s.badgeClass}`}>
                                {s.label}
                              </span>
                            </div>
                            <span className="font-title text-title-sm text-light-on-surface text-balance">
                              {item.subject}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {item.location ? `${item.location} • ` : ""}
                              {formatShortDate(item.created_at)}
                            </span>
                          </div>
                          <Link
                            to={`/staff/triage/${item.id}`}
                            className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary shrink-0 self-start sm:self-center"
                          >
                            Review Triage
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
