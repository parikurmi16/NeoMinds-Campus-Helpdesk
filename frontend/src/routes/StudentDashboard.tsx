import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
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

export function StudentDashboard() {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [recent, setRecent] = useState<ComplaintOut[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<PaginatedComplaintsOut>("/complaints?page=1&page_size=3")
      .then((res) => {
        if (!active) return;
        setRecent(res.items);
        setTotalCount(res.total);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Failed to load your requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const initials = (user?.full_name ?? "ST")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-background text-light-on-background font-body">
      {/* Persistent Student Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-light-surface border-r border-light-outline-variant min-h-screen shrink-0">
        <div className="p-gutter-lg border-b border-light-outline-variant flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              school
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">
              Campus Helpdesk
            </span>
            <span className="font-label text-label-sm text-light-secondary">
              Student Portal
            </span>
          </div>
        </div>

        <nav aria-label="Student navigation" className="flex-1 p-gutter-md flex flex-col gap-1">
          <Link
            to="/student"
            aria-current="page"
            className="flex items-center gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container transition-colors duration-state-change"
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              home
            </span>
            <span className="font-label text-label-lg">Dashboard</span>
          </Link>
          <Link
            to="/student/submit"
            className="flex items-center gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              add_circle
            </span>
            <span className="font-label text-label-lg">Submit a Request</span>
          </Link>
          <Link
            to="/student/requests"
            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                list_alt
              </span>
              <span className="font-label text-label-lg">My Requests</span>
            </span>
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm tabular-nums">
              {totalCount}
            </span>
          </Link>
        </nav>

        <div className="p-gutter-md border-t border-light-outline-variant flex flex-col gap-2">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-light-secondary text-light-on-secondary flex items-center justify-center shrink-0">
              <span className="font-label text-label-md">{initials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-sm text-light-on-surface truncate">
                {user?.full_name ?? "Student"}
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
              Student Dashboard
            </span>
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
            <nav aria-label="Mobile student navigation" className="flex flex-col gap-1">
              <Link
                to="/student"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
              >
                Dashboard
              </Link>
              <Link
                to="/student/submit"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg"
              >
                Submit a Request
              </Link>
              <Link
                to="/student/requests"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg"
              >
                My Requests ({totalCount})
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
          {/* Campus Hero Banner */}
          <section
            aria-label="Welcome and submit a complaint"
            className="relative overflow-hidden rounded-lg border border-light-outline-variant shadow-sm bg-light-primary"
          >
            <img
              src={CAMPUS_HERO_IMAGE}
              alt="University campus courtyard and academic buildings"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-light-primary/80" />

            <div className="relative z-10 p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
              <header className="flex flex-col gap-1.5 max-w-2xl">
                <span className="font-label text-label-md text-light-secondary-container">
                  University Student Support Center
                </span>
                <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-primary">
                  How can we help you today?
                </h1>
                <p className="font-body text-body-lg text-light-primary-container">
                  Report a campus issue and track its progress from submission to resolution.
                </p>
              </header>

              <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-sm max-w-xl">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        edit_document
                      </span>
                    </span>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      Submit a Campus Support Request
                    </h2>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                    Describe your issue and location—our triage team routes hostel, Wi-Fi,
                    laboratory, fee, and examination complaints directly to the right department.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {[
                      "Hostel Problems",
                      "Wi-Fi & Internet",
                      "Laboratory",
                      "Fee-Related",
                      "Examination",
                    ].map((tag) => (
                      <span
                        key={tag}
                        className="font-label text-label-sm px-2.5 py-1 rounded-full bg-light-surface-container text-light-on-surface-variant"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <Link
                  to="/student/submit"
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded bg-light-primary text-light-on-primary font-label hover:bg-light-secondary transition-colors duration-state-change shadow-sm shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    add
                  </span>
                  <span className="text-label-lg font-label">Submit a Request</span>
                </Link>
              </article>
            </div>
          </section>

          {/* Recent Requests Snapshot */}
          <section aria-labelledby="recent-requests-heading" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="recent-requests-heading"
                className="font-headline text-headline-sm text-light-on-surface"
              >
                Your Recent Requests
              </h2>
              <Link
                to="/student/requests"
                className="font-label text-label-md text-light-secondary hover:underline"
              >
                View all requests
              </Link>
            </div>

            {loading && (
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant font-body text-body-md">
                Loading your recent requests…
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

            {!loading && !error && recent.length === 0 && (
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant font-body text-body-md">
                You have not submitted any requests yet.
              </div>
            )}

            {!loading && !error && recent.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
                {recent.map((req) => {
                  const statusInfo = STATUS_DISPLAY[req.status] ?? {
                    label: req.status,
                    badgeClass: "bg-light-surface-container text-light-on-surface",
                  };
                  return (
                    <Link
                      key={req.id}
                      to="/student/requests"
                      className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:border-light-secondary transition-colors duration-state-change flex flex-col justify-between gap-3"
                    >
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                            {req.reference_code}
                          </span>
                          <span
                            className={`font-label text-label-sm px-2 py-0.5 rounded-full ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                        <h3 className="font-title text-title-md text-light-on-surface">
                          {req.subject}
                        </h3>
                      </div>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {req.location ? `${req.location} • ` : ""}
                        {formatShortDate(req.created_at)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
