import { ChangeEvent, DragEvent, FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ApiError, apiPost, ComplaintOut, uploadComplaintAttachments } from "../services/api";

const CAMPUS_HERO_IMAGE =
  "/campus-bg.jpg";

export function SubmitRequest() {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [studentCategory, setStudentCategory] = useState("Internet / Wi-Fi");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const [selectedImages, setSelectedImages] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceIndexRef = useRef<number | null>(null);

  const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
  const MAX_FILES = 5;
  const MAX_BYTES = 5 * 1024 * 1024;

  function validateAndAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);

    if (replaceIndexRef.current !== null) {
      const idx = replaceIndexRef.current;
      replaceIndexRef.current = null;
      const file = incoming[0];
      if (!ALLOWED_TYPES.has(file.type)) {
        setError("Unsupported file type. Please select JPG, JPEG, PNG, or WEBP.");
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB limit.`);
        return;
      }
      setError(null);
      setSelectedImages((prev) =>
        prev.map((item, i) => {
          if (i !== idx) return item;
          URL.revokeObjectURL(item.previewUrl);
          return { file, previewUrl: URL.createObjectURL(file) };
        })
      );
      return;
    }

    if (selectedImages.length + incoming.length > MAX_FILES) {
      setError(`You can upload a maximum of ${MAX_FILES} images per complaint.`);
      return;
    }

    const valid: Array<{ file: File; previewUrl: string }> = [];
    for (const file of incoming) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError(`"${file.name}" is not supported. Allowed formats: JPG, JPEG, PNG, WEBP.`);
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB limit.`);
        return;
      }
      valid.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    setError(null);
    setSelectedImages((prev) => [...prev, ...valid]);
  }

  function handleRemoveImage(index: number) {
    setSelectedImages((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  function handleReplaceClick(index: number) {
    replaceIndexRef.current = index;
    fileInputRef.current?.click();
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    validateAndAddFiles(event.dataTransfer.files);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    validateAndAddFiles(event.target.files);
    event.target.value = "";
  }

  const initials = (user?.full_name ?? "ST")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedSubject = subject.trim();
    const trimmedDesc = description.trim();
    const trimmedLoc = location.trim();

    if (trimmedSubject.length < 3) {
      setError("Please enter a subject of at least 3 characters.");
      return;
    }
    if (trimmedDesc.length < 10) {
      setError("Please provide a detailed complaint description (at least 10 characters).");
      return;
    }

    setError(null);
    setSubmittedRef(null);
    setSubmitting(true);
    setUploadStatus(null);
    try {
      const created = await apiPost<
        ComplaintOut,
        { subject: string; student_category: string; location: string | null; description: string }
      >("/complaints", {
        subject: trimmedSubject,
        student_category: studentCategory,
        location: trimmedLoc || null,
        description: trimmedDesc,
      });

      if (selectedImages.length > 0) {
        setUploadStatus(`Uploading ${selectedImages.length} image(s)…`);
        await uploadComplaintAttachments(
          created.id,
          selectedImages.map((item) => item.file)
        );
      }

      setSubmittedRef(created.reference_code);
      setSubject("");
      setDescription("");
      setLocation("");
      selectedImages.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setSelectedImages([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit request.");
    } finally {
      setSubmitting(false);
      setUploadStatus(null);
    }
  }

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
            aria-current="page"
            className="flex items-center gap-3 px-3 py-2.5 rounded bg-light-primary-container text-light-on-primary-container transition-colors duration-state-change"
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              add_circle
            </span>
            <span className="font-label text-label-lg">Submit a Request</span>
          </Link>
          <Link
            to="/student/requests"
            className="flex items-center gap-3 px-3 py-2.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              list_alt
            </span>
            <span className="font-label text-label-lg">My Requests</span>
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
              Submit a Request
            </span>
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
                className="px-3 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
              >
                Submit a Request
              </Link>
              <Link
                to="/student/requests"
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded text-light-on-surface-variant font-label text-label-lg"
              >
                My Requests
              </Link>
            </nav>
          </div>
        )}

        <main className="relative z-10 flex-1 p-gutter-lg max-w-3xl w-full mx-auto flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
              Submit a Support Request
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Tell us what happened and where. Our helpdesk team will route your request to the
              right campus department.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
          >
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Subject</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={150}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Ceiling pipe leakage near study desk power outlet"
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
              />
              <span className="font-body text-body-sm text-light-on-surface-variant">
                A short, clear title helps staff prioritize your request.
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Problem Category
              </span>
              <select
                value={studentCategory}
                onChange={(e) => setStudentCategory(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
              >
                <option value="Internet / Wi-Fi">Internet / Wi-Fi</option>
                <option value="Classroom / Lecture Hall">Classroom / Lecture Hall</option>
                <option value="Electricity / Power">Electricity / Power</option>
                <option value="Water Supply">Water Supply</option>
                <option value="Washroom / Sanitation">Washroom / Sanitation</option>
                <option value="Library">Library</option>
                <option value="Lab / Computer Equipment">Lab / Computer Equipment</option>
                <option value="Hostel / Accommodation">Hostel / Accommodation</option>
                <option value="Security / Safety">Security / Safety</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Complaint description
              </span>
              <textarea
                rows={5}
                required
                minLength={10}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the problem in detail, including when it started and any safety concerns..."
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
              />
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Your exact message is always shown directly to the staff member reviewing your case.
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Location / Building / Room
              </span>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[18px] text-light-outline absolute left-3 pointer-events-none"
                >
                  location_on
                </span>
                <input
                  type="text"
                  maxLength={150}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Hostel Block B, 3rd Floor, Room 314"
                  className="w-full rounded border border-light-outline-variant bg-light-surface pl-9 pr-3 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-secondary focus:ring-2 focus:ring-light-secondary-container focus:outline-none"
                />
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                For fee or exam issues, enter your department or exam hall if applicable.
              </span>
            </label>

            {/* Image Attachments (Optional) */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-label-md text-light-on-surface">
                Attach Images (Optional, up to 5)
              </span>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-md border-2 border-dashed p-gutter-md text-center transition-colors ${
                  isDragging
                    ? "border-light-secondary bg-light-secondary-container/20"
                    : "border-light-outline-variant bg-light-surface-container-low"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex flex-col items-center gap-2">
                  <span className="material-symbols-outlined text-[28px] text-light-outline" aria-hidden="true">
                    cloud_upload
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Drag and drop JPG, PNG, or WEBP images here (max 5 MB each)
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      replaceIndexRef.current = null;
                      fileInputRef.current?.click();
                    }}
                    className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                  >
                    Browse Files
                  </button>
                </div>
              </div>

              {selectedImages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm pt-1">
                  {selectedImages.map((item, idx) => (
                    <div
                      key={item.previewUrl}
                      className="rounded border border-light-outline-variant bg-light-surface p-2 flex flex-col gap-1.5"
                    >
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-full h-24 object-cover rounded"
                      />
                      <span className="font-body text-body-sm text-light-on-surface truncate">
                        {item.file.name}
                      </span>
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => handleReplaceClick(idx)}
                          className="font-label text-label-sm text-light-secondary hover:underline"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          className="font-label text-label-sm text-light-error hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {uploadStatus && (
              <div className="p-gutter-md rounded bg-status-info-container text-on-status-info-container font-label text-label-md">
                {uploadStatus}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-gutter-md rounded bg-light-error-container text-light-on-error-container font-label text-label-md"
              >
                {error}
              </div>
            )}

            {submittedRef && (
              <div className="p-gutter-md rounded bg-priority-low-container border border-priority-low text-on-priority-low-container flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-label text-label-md">
                    Your request has been submitted as {submittedRef}.
                  </span>
                </span>
                <Link to="/student/requests" className="font-label text-label-md underline">
                  Track Request
                </Link>
              </div>
            )}

            <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
              <Link
                to="/student"
                className="px-gutter-md py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-lg hover:bg-light-surface-container"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label hover:bg-light-secondary transition-colors duration-state-change shadow-sm disabled:opacity-60"
              >
                <span className="text-label-lg font-label">
                  {submitting ? "Submitting…" : "Submit Request"}
                </span>
              </button>
            </footer>
          </form>
        </main>
      </div>
    </div>
  );
}
