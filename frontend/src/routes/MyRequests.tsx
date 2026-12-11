import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AttachmentGallery } from "../components/AttachmentGallery";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiGet,
  ComplaintDetailOut,
  ComplaintOut,
  formatShortDate,
  PaginatedComplaintsOut,
  STATUS_DISPLAY,
} from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

export function MyRequests() {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [requests, setRequests] = useState<ComplaintOut[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ComplaintDetailOut | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<PaginatedComplaintsOut>("/complaints?page=1&page_size=50")
      .then((res) => {
        if (!active) return;
        setRequests(res.items);
        if (res.items.length > 0) {
          setSelectedId(res.items[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setListError(err instanceof ApiError ? err.message : "Failed to load your requests.");
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    setDetailError(null);
    apiGet<ComplaintDetailOut>(`/complaints/${selectedId}`)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) {
          setDetailError(err instanceof ApiError ? err.message : "Failed to load request details.");
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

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
            className="flex items-center gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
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
            aria-current="page"
            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container transition-colors duration-state-change"
          >
            <span className="flex items-center gap-3">
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                list_alt
              </span>
              <span className="font-label text-label-lg">My Requests</span>
            </span>
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm tabular-nums">
              {requests.length}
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
            <span className="font-title text-title-md text-light-on-surface">My Requests</span>
          </div>
        </header>

        {mobileNavOpen && (
          <div className="lg:hidden bg-light-surface border-b border-light-outline-variant p-gutter-md relative z-10">
            <nav aria-label="Mobile student navigation" className="flex flex-col gap-1">
              <Link
                to="/student"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg"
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
                className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
              >
                My Requests ({requests.length})
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
                My Submitted Requests
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Select any request to view its full details and updates from campus staff.
              </p>
            </div>
            <Link
              to="/student/submit"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-light-primary text-light-on-primary font-label hover:bg-light-secondary transition-colors duration-state-change shadow-sm shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span className="text-label-lg font-label">Submit a Request</span>
            </Link>
          </div>

          {loadingList && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg text-light-on-surface-variant font-body text-body-md">
              Loading your requests…
            </div>
          )}

          {listError && (
            <div
              role="alert"
              className="bg-light-error-container text-light-on-error-container rounded-md p-gutter-md font-label text-label-md"
            >
              {listError}
            </div>
          )}

          {!loadingList && !listError && requests.length === 0 && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
                inbox
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface">No requests yet</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Submit a campus support request to start tracking its progress here.
              </p>
            </div>
          )}

          {!loadingList && !listError && requests.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              {/* Requests Table */}
              <div className="lg:col-span-7 w-full overflow-x-auto bg-light-surface border border-light-outline-variant rounded-md shadow-sm">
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
                        <span className="font-label text-label-md">Status</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-3 text-light-on-surface-variant">
                        <span className="font-label text-label-md">Submitted</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {requests.map((req) => {
                      const isSelected = req.id === selectedId;
                      const statusInfo = STATUS_DISPLAY[req.status] ?? {
                        label: req.status,
                        badgeClass: "bg-light-surface-container text-light-on-surface",
                      };
                      return (
                        <tr
                          key={req.id}
                          onClick={() => setSelectedId(req.id)}
                          className={`cursor-pointer transition-colors duration-state-change ${
                            isSelected
                              ? "bg-light-surface-container-low hover:bg-light-surface-container"
                              : "hover:bg-light-surface-container-low"
                          }`}
                        >
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                              {req.reference_code}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="font-title text-title-sm text-light-on-surface">
                              {req.subject}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span
                              className={`font-label text-label-sm px-2.5 py-1 rounded-full ${statusInfo.badgeClass}`}
                            >
                              {statusInfo.label}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5 whitespace-nowrap">
                            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                              {formatShortDate(req.created_at)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Selected Request Detail & Public Updates */}
              <aside
                aria-label="Request details"
                className="lg:col-span-5 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
              >
                {loadingDetail && (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Loading details…
                  </p>
                )}

                {detailError && (
                  <div
                    role="alert"
                    className="p-3 rounded bg-light-error-container text-light-on-error-container font-label text-label-md"
                  >
                    {detailError}
                  </div>
                )}

                {!loadingDetail && !detailError && detail && (
                  <>
                    <header className="flex items-start justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                          {detail.reference_code}
                        </span>
                        <h2 className="font-headline text-headline-sm text-light-on-surface">
                          {detail.subject}
                        </h2>
                        {detail.location && (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {detail.location}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-label text-label-sm px-2.5 py-1 rounded-full shrink-0 ${
                          (STATUS_DISPLAY[detail.status] ?? { badgeClass: "bg-light-surface-container text-light-on-surface" }).badgeClass
                        }`}
                      >
                        {(STATUS_DISPLAY[detail.status] ?? { label: detail.status }).label}
                      </span>
                    </header>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Your Submitted Description
                      </span>
                      <p className="font-body text-body-md text-light-on-surface text-pretty bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                        {detail.description}
                      </p>
                    </div>

                    <AttachmentGallery
                      complaintId={detail.id}
                      attachments={detail.attachments ?? []}
                    />

                    <div className="flex flex-col gap-2">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Staff Updates
                      </span>
                      {detail.updates.length === 0 ? (
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          No public updates have been posted yet.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2.5">
                          {detail.updates.map((upd) => (
                            <div
                              key={upd.id}
                              className="p-3 rounded border border-light-outline-variant bg-light-surface flex flex-col gap-0.5"
                            >
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                {formatShortDate(upd.created_at)}
                              </span>
                              <span className="font-body text-body-md text-light-on-surface">
                                {upd.message}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </aside>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
