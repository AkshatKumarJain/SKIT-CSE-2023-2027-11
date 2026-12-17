import { useCallback, useEffect, useState } from "react";
import {
  getCoordinatorPPTQueue,
  submitCoordinatorReview,
} from "../../services/labFacultyService";
import "./LabPPTReview.css";

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFileSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function personName(person) {
  if (!person) return "—";
  if (typeof person === "string") return person;
  return person.name || person.email || "—";
}

function ReviewCard({ ppt, onReviewed }) {
  const [comment, setComment] = useState("");
  const [pendingAction, setPendingAction] = useState(""); // "approve" | "reject"
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const version =
    ppt.currentVersion || ppt.versions?.[ppt.versions.length - 1] || null;
  const team = ppt.teamId;
  const members = team?.memberIds || [];
  const mentorReview = version?.mentorReview;

  const handleSubmit = async (approved) => {
    if (!approved && !comment.trim()) {
      setError("Please write the reason for rejecting this presentation.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      await submitCoordinatorReview(ppt._id, {
        approved,
        comment: comment.trim(),
        versionNumber: version?.versionNumber,
      });

      await onReviewed();
    } catch (err) {
      setError(err?.message || "Unable to submit your review.");
      setPendingAction("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="lpr-card">
      <div className="lpr-card-top">
        <div>
          <h2>{ppt.projectId?.title || "Project"}</h2>
          <p>{ppt.projectId?.domain || ""}</p>
        </div>

        <span className="lpr-badge">Version {version?.versionNumber ?? "—"}</span>
      </div>

      <div className="lpr-details">
        <div>
          <span>Team Leader</span>
          <strong>{personName(team?.leaderId)}</strong>
        </div>
        <div>
          <span>Team Members</span>
          <strong>
            {members.length ? members.map(personName).join(", ") : "—"}
          </strong>
        </div>
        <div>
          <span>Mentor</span>
          <strong>{personName(ppt.mentorId)}</strong>
        </div>
        <div>
          <span>Submitted</span>
          <strong>{formatDate(version?.uploadedAt)}</strong>
        </div>
      </div>

      {version && (
        <div className="lpr-file">
          <div className="lpr-file-icon">PPT</div>

          <div className="lpr-file-info">
            <strong>{version.fileName}</strong>
            <span>{formatFileSize(version.fileSize)}</span>
          </div>

          {version.fileUrl && (
            <a
              className="lpr-btn lpr-btn-primary"
              href={version.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              ↓ Download
            </a>
          )}
        </div>
      )}

      {mentorReview?.decision === "APPROVED" && (
        <div className="lpr-mentor">
          <strong>Approved by mentor</strong>
          <span>
            {personName(mentorReview.reviewerId)} ·{" "}
            {formatDate(mentorReview.reviewedAt)}
          </span>
          {mentorReview.comment && <p>{mentorReview.comment}</p>}
        </div>
      )}

      {error && (
        <div className="lpr-alert" role="alert">
          {error}
        </div>
      )}

      <label className="lpr-field">
        <span>Your feedback</span>
        <textarea
          rows={3}
          value={comment}
          onChange={(event) => {
            setComment(event.target.value);
            setError("");
          }}
          placeholder="Optional when approving. Required when rejecting."
          disabled={submitting}
        />
      </label>

      {pendingAction === "" && (
        <div className="lpr-actions">
          <button
            type="button"
            className="lpr-btn lpr-btn-green"
            onClick={() => setPendingAction("approve")}
            disabled={submitting}
          >
            Approve
          </button>

          <button
            type="button"
            className="lpr-btn lpr-btn-red-outline"
            onClick={() => {
              if (!comment.trim()) {
                setError("Please write the reason for rejecting this presentation.");
                return;
              }

              setPendingAction("reject");
            }}
            disabled={submitting}
          >
            Reject
          </button>
        </div>
      )}

      {pendingAction !== "" && (
        <div className="lpr-confirm">
          <p>
            {pendingAction === "approve"
              ? "Approve this presentation? The project will be fully approved."
              : "Reject this presentation? The team's application will be closed and they must select a new project."}
          </p>

          <div className="lpr-actions">
            <button
              type="button"
              className={`lpr-btn ${
                pendingAction === "approve" ? "lpr-btn-green" : "lpr-btn-red"
              }`}
              onClick={() => handleSubmit(pendingAction === "approve")}
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Yes, confirm"}
            </button>

            <button
              type="button"
              className="lpr-btn lpr-btn-light"
              onClick={() => setPendingAction("")}
              disabled={submitting}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LabPPTReview() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      setQueue(await getCoordinatorPPTQueue());
    } catch (err) {
      setError(err?.message || "Unable to load presentations for review.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  return (
    <section className="lpr-page">
      <div className="lpr-header">
        <div>
          <span className="lpr-label">LAB FACULTY</span>
          <h1>PPT Review</h1>
          <p>
            Presentations approved by the mentor and waiting for your final
            review. Only teams from your assigned sections are shown.
          </p>
        </div>

        <span className="lpr-count">
          {queue.length} pending
        </span>
      </div>

      {error && (
        <div className="lpr-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="lpr-state">Loading presentations...</div>
      ) : queue.length === 0 && !error ? (
        <div className="lpr-state">
          No presentation is waiting for your review right now.
        </div>
      ) : (
        queue.map((ppt) => (
          <ReviewCard key={ppt._id} ppt={ppt} onReviewed={loadQueue} />
        ))
      )}
    </section>
  );
}

export default LabPPTReview;
