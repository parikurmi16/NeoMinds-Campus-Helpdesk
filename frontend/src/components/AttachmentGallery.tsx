import { useEffect, useState } from "react";
import { ComplaintAttachmentOut, fetchAttachmentObjectUrl } from "../services/api";

interface AttachmentGalleryProps {
  complaintId: number;
  attachments: ComplaintAttachmentOut[];
}

export function AttachmentGallery({ complaintId, attachments }: AttachmentGalleryProps) {
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<number, boolean>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string>("");

  useEffect(() => {
    let active = true;
    const created: string[] = [];

    setUrls({});
    setErrors({});

    for (const att of attachments) {
      fetchAttachmentObjectUrl(complaintId, att.id)
        .then((objUrl) => {
          if (!active) {
            URL.revokeObjectURL(objUrl);
            return;
          }
          created.push(objUrl);
          setUrls((prev) => ({ ...prev, [att.id]: objUrl }));
        })
        .catch(() => {
          if (active) {
            setErrors((prev) => ({ ...prev, [att.id]: true }));
          }
        });
    }

    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [complaintId, attachments]);

  return (
    <div className="flex flex-col gap-2">
      <span className="font-label text-label-md text-light-on-surface-variant">
        Attachments ({attachments.length})
      </span>

      {attachments.length === 0 ? (
        <p className="font-body text-body-sm text-light-on-surface-variant">
          No attachments uploaded.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
          {attachments.map((att) => {
            const url = urls[att.id];
            const hasErr = errors[att.id];
            return (
              <div
                key={att.id}
                className="rounded border border-light-outline-variant bg-light-surface-container-low p-1.5 flex flex-col gap-1"
              >
                {hasErr ? (
                  <div className="h-24 flex items-center justify-center text-light-error font-body text-body-sm">
                    Failed to load
                  </div>
                ) : !url ? (
                  <div className="h-24 flex items-center justify-center text-light-on-surface-variant font-body text-body-sm">
                    Loading…
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewUrl(url);
                      setPreviewName(att.original_file_name);
                    }}
                    className="block w-full text-left focus:outline-none"
                  >
                    <img
                      src={url}
                      alt={att.original_file_name}
                      className="w-full h-24 object-cover rounded hover:opacity-90 transition-opacity"
                    />
                  </button>
                )}
                <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                  {att.original_file_name}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-light-scrim/70 flex items-center justify-center p-gutter-md"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-light-surface rounded-md p-gutter-md max-w-3xl w-full flex flex-col gap-2 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-title text-title-sm text-light-on-surface truncate">
                {previewName}
              </span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="px-2.5 py-1 rounded border border-light-outline-variant text-light-on-surface font-label text-label-sm"
              >
                Close
              </button>
            </div>
            <img
              src={previewUrl}
              alt={previewName}
              className="max-h-[75vh] w-auto mx-auto rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
