import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getMentorPPTQueue,
  submitMentorPPTReview,
} from "../../services/mentorPPTService";
import "./MentorPPTReview.css";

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

function idOf(value) {
  return String(value?._id ?? value ?? "");
}

function ReviewCard({ ppt, onReviewed }) {
  const navigate = useNavigate();

  const [comment, setComment] = useState("");
  const [pendingAction, setPendingAction] = useState(""); // "approve" | "reject"
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const version =
    ppt.currentVersion || ppt.versions?.[ppt.versions.length - 1] || null;
  const team = ppt.teamId;
  const members = team?.memberIds || [];
  const isRevision = (version?.versionNumber || 1) > 1;

  // Earlier mentor feedback, so the mentor can check the new version against it.
  const lastFeedback = [...(ppt.reviewHistory || [])]
    .reverse()
    .find((entry) => entry.stage === "MENTOR" && entry.decision === "REJECTED");

  const handleSubmit = async (approved) => {
    if (!approved && !comment.trim()) {
      setError("Please write what the team needs to change.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      await submitMentorPPTReview(ppt._id, {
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
    <div className="mpr-card">
      <div className="mpr-card-top">
        <div>
          <h2>{ppt.projectId?.title || "Project"}</h2>
          <p>{ppt.projectId?.domain || ""}</p>
        </div>

        <span className="mpr-badge">
          {isRevision ? `Revised · Version ${version?.versionNumber}` : "Version 1"}
        </span>
      </div>

      <div className="mpr-details">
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
          <span>Submitted</span>
          <strong>{formatDate(version?.uploadedAt)}</strong>
        </div>
      </div>

      {version && (
        <div className="mpr-file">
          <div className="mpr-file-icon">PPT</div>

          <div className="mpr-file-info">
            <strong>{version.fileName}</strong>
            <span>{formatFileSize(version.fileSize)}</span>
          </div>

          {version.fileUrl && (
            <a
              className="mpr-btn mpr-btn-primary"
              href={version.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              ↓ Download
            </a>
          )}
        </div>
      )}

      {isRevision && lastFeedback?.comment && (
        <div className="mpr-mentor">
          <strong>Your earlier feedback</strong>
          <span>{formatDate(lastFeedback.reviewedAt)}</span>
          <p>{lastFeedback.comment}</p>
        </div>
      )}

      {error && (
        <div className="mpr-alert" role="alert">
          {error}
        </div>
      )}

      <label className="mpr-field">
        <span>Your feedback</span>
        <textarea
          rows={3}
          value={comment}
          onChange={(event) => {
            setComment(event.target.value);
            setError("");
          }}
          placeholder="Optional when approving. Required when requesting changes."
          disabled={submitting}
        />
      </label>

      {pendingAction === "" && (
        <div className="mpr-actions">
          <button
            type="button"
            className="mpr-btn mpr-btn-green"
            onClick={() => setPendingAction("approve")}
            disabled={submitting}
          >
            Approve
          </button>

          <button
            type="button"
            className="mpr-btn mpr-btn-red-outline"
            onClick={() => {
              if (!comment.trim()) {
                setError("Please write what the team needs to change.");
                return;
              }

              setPendingAction("reject");
            }}
            disabled={submitting}
          >
            Request Changes
          </button>

          <button
            type="button"
            className="mpr-link-button"
            onClick={() => navigate(`/teacher/project/${idOf(ppt.applicationId)}`)}
            disabled={submitting}
          >
            View project progress
          </button>
        </div>
      )}

      {pendingAction !== "" && (
        <div className="mpr-confirm">
          <p>
            {pendingAction === "approve"
              ? "Approve this PPT? It will go to the lab faculty for the final decision."
              : "Send this PPT back to the team for changes? The team leader can then upload a revised version, and it comes to you again."}
          </p>

          <div className="mpr-actions">
            <button
              type="button"
              className={`mpr-btn ${
                pendingAction === "approve" ? "mpr-btn-green" : "mpr-btn-red"
              }`}
              onClick={() => handleSubmit(pendingAction === "approve")}
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Yes, confirm"}
            </button>

            <button
              type="button"
              className="mpr-btn mpr-btn-light"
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

function MentorPPTReview() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      setQueue(await getMentorPPTQueue());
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
    <section className="mpr-page">
      <div className="mpr-header">
        <div>
          <span className="mpr-label">MENTOR</span>
          <h1>PPT Review</h1>
          <p>
            Presentations uploaded by the teams you mentor. After you approve,
            the lab faculty of the team's section gives the final decision.
          </p>
        </div>

        <span className="mpr-count">{queue.length} pending</span>
      </div>

      <div className="mpr-flow">
        Step 1 of 2: your review. Approve to send the PPT to the lab faculty, or
        request changes to send it back to the team for a revised version.
      </div>

      {error && (
        <div className="mpr-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mpr-state">Loading presentations...</div>
      ) : queue.length === 0 && !error ? (
        <div className="mpr-state">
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

export default MentorPPTReview;
