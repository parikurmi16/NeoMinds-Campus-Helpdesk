import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiGet,
  ComplaintOut,
  formatShortDate,
  PaginatedComplaintsOut,
  STATUS_DISPLAY,
} from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

export function StaffRequestQueue() {
  const { user, logout } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activePriority = searchParams.get("priority");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [items, setItems] = useState<ComplaintOut[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ page: "1", page_size: "50" });
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (search.trim()) params.set("search", search.trim());

    apiGet<PaginatedComplaintsOut>(`/complaints?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Failed to load request queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, statusFilter]);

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
            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container transition-colors duration-state-change"
          >
            <span className="flex items-center gap-3">
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                inbox
              </span>
              <span className="font-label text-label-lg">Request Queue</span>
            </span>
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary font-label tabular-nums">
              <span className="text-label-sm">{total}</span>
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
            <span className="font-title text-title-md text-light-on-surface">Request Queue</span>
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
                className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg"
              >
                Overview
              </Link>
              <Link
                to="/staff/queue"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
              >
                Request Queue ({total})
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
              Incoming Request Queue
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Filter by status or search and open any request to review AI triage suggestions.
            </p>
            {activePriority && (
              <div className="flex items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                  Priority filter: {activePriority.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchParams({})}
                  className="font-label text-label-sm text-light-secondary hover:underline"
                >
                  Clear priority filter
                </button>
              </div>
            )}
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md shadow-sm grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
            <div className="md:col-span-7">
              <label
                htmlFor="queue-search"
                className="font-label text-label-md text-light-on-surface block mb-1"
              >
                Search requests
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[18px] text-light-outline absolute left-3 pointer-events-none"
                >
                  search
                </span>
                <input
                  id="queue-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by reference code or subject..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface pl-9 pr-3 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="status-filter"
                className="font-label text-label-md text-light-on-surface block mb-1"
              >
                Status
              </label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="new">New</option>
                <option value="triaged">Triaged</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting">Waiting</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-light-error-container text-light-on-error-container rounded-md p-gutter-md font-label text-label-md"
            >
              {error}
            </div>
          )}

          {/* Request Queue Table */}
          <div className="w-full overflow-x-auto bg-light-surface border border-light-outline-variant rounded-md shadow-sm">
            {loading ? (
              <div className="p-gutter-lg text-light-on-surface-variant font-body text-body-md">
                Loading requests…
              </div>
            ) : (
              <>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-3 text-light-on-surface-variant">
                        <span className="font-label text-label-md">Request ID</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-3 text-light-on-surface-variant">
                        <span className="font-label text-label-md">Subject</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-3 text-light-on-surface-variant">
                        <span className="font-label text-label-md">Location</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-3 text-light-on-surface-variant">
                        <span className="font-label text-label-md">Status</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-3 text-light-on-surface-variant">
                        <span className="font-label text-label-md">Submitted</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-3 text-right text-light-on-surface-variant">
                        <span className="font-label text-label-md">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {items.map((item) => {
                      const s = STATUS_DISPLAY[item.status] ?? {
                        label: item.status,
                        badgeClass: "bg-light-surface-container text-light-on-surface",
                      };
                      const isAssigned =
                        item.status === "assigned" ||
                        item.status === "in_progress" ||
                        item.status === "waiting" ||
                        item.status === "resolved";
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                              {item.reference_code}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="font-body text-body-md text-light-on-surface">
                              {item.subject}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {item.location ?? "—"}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-full font-label text-label-sm ${s.badgeClass}`}>
                              {s.label}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                              {formatShortDate(item.created_at)}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5 text-right whitespace-nowrap">
                            {isAssigned ? (
                              <Link
                                to={`/staff/assignments/${item.id}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                              >
                                View Handoff
                              </Link>
                            ) : (
                              <Link
                                to={`/staff/triage/${item.id}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary"
                              >
                                Review Triage
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {items.length === 0 && (
                  <div className="p-gutter-xl text-center flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
                      inbox
                    </span>
                    <h3 className="font-title text-title-lg text-light-on-surface">
                      No matching requests found
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Try clearing your search query or adjusting the status filter.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
