import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getLabSRSQueue,
  getMentorSRSQueue,
  submitLabSRSReview,
  submitMentorSRSReview,
} from "../../services/projectSRSService.js";
import "./SRSReview.css";

const STAGES = {
  mentor: {
    label: "MENTOR",
    title: "SRS Review",
    description:
      "SRS documents uploaded by the teams you mentor. After you approve, the lab faculty of the team's section reviews it next.",
    flow: "Step 1 of 2: your review. Approve to send the SRS to the lab faculty, or request changes to send it back to the team.",
    empty: "No SRS is waiting for your review right now.",
    approveText: "Approve this SRS? It will go to the lab faculty for the final review.",
    rejectText: "Send this SRS back to the team for changes? They will upload a new version.",
    loadQueue: getMentorSRSQueue,
    submitReview: submitMentorSRSReview,
  },
  lab: {
    label: "LAB FACULTY",
    title: "SRS Review",
    description:
      "SRS documents approved by the mentor and waiting for your final review. Only teams from your assigned sections are shown.",
    flow: "Step 2 of 2: final review. Approve to accept the SRS, or request changes to send it back to the team (a new version goes to the mentor again).",
    empty: "No SRS is waiting for your review right now.",
    approveText: "Accept this SRS? It will be marked as accepted for the team.",
    rejectText: "Send this SRS back to the team for changes? A new version will go to the mentor again.",
    loadQueue: getLabSRSQueue,
    submitReview: submitLabSRSReview,
  },
};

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

function ReviewCard({ srs, stage, config, onReviewed }) {
  const navigate = useNavigate();

  const [comment, setComment] = useState("");
  const [pendingAction, setPendingAction] = useState(""); // "approve" | "reject"
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const version =
    srs.currentVersion || srs.versions?.[srs.versions.length - 1] || null;
  const team = srs.teamId;
  const members = team?.memberIds || [];
  const mentorReview = version?.mentorReview;

  const handleSubmit = async (approved) => {
    if (!approved && !comment.trim()) {
      setError("Please write what the team needs to change.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      await config.submitReview(srs._id, {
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

  const openProject = () => {
    navigate(`/teacher/project/${idOf(srs.applicationId)}`);
  };

  return (
    <div className="sr-card">
      <div className="sr-card-top">
        <div>
          <h2>{srs.projectId?.title || "Project"}</h2>
          <p>{srs.projectId?.domain || ""}</p>
        </div>

        <span className="sr-badge">Version {version?.versionNumber ?? "—"}</span>
      </div>

      <div className="sr-details">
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
          <strong>{personName(srs.mentorId)}</strong>
        </div>
        <div>
          <span>Submitted</span>
          <strong>{formatDate(version?.uploadedAt)}</strong>
        </div>
      </div>

      {version && (
        <div className="sr-file">
          <div className="sr-file-icon">DOC</div>

          <div className="sr-file-info">
            <strong>{version.fileName}</strong>
            <span>{formatFileSize(version.fileSize)}</span>
          </div>

          {version.fileUrl && (
            <a
              className="sr-btn sr-btn-primary"
              href={version.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              ↓ Download
            </a>
          )}
        </div>
      )}

      {stage === "lab" && mentorReview?.decision === "APPROVED" && (
        <div className="sr-mentor">
          <strong>Approved by the mentor</strong>
          <span>
            {personName(mentorReview.reviewerId)} ·{" "}
            {formatDate(mentorReview.reviewedAt)}
          </span>
          {mentorReview.comment && <p>{mentorReview.comment}</p>}
        </div>
      )}

      {error && (
        <div className="sr-alert" role="alert">
          {error}
        </div>
      )}

      <label className="sr-field">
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
        <div className="sr-actions">
          <button
            type="button"
            className="sr-btn sr-btn-green"
            onClick={() => setPendingAction("approve")}
            disabled={submitting}
          >
            Approve
          </button>

          <button
            type="button"
            className="sr-btn sr-btn-red-outline"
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
            className="sr-link-button"
            onClick={openProject}
            disabled={submitting}
          >
            View project progress
          </button>
        </div>
      )}

      {pendingAction !== "" && (
        <div className="sr-confirm">
          <p>
            {pendingAction === "approve"
              ? config.approveText
              : config.rejectText}
          </p>

          <div className="sr-actions">
            <button
              type="button"
              className={`sr-btn ${
                pendingAction === "approve" ? "sr-btn-green" : "sr-btn-red"
              }`}
              onClick={() => handleSubmit(pendingAction === "approve")}
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Yes, confirm"}
            </button>

            <button
              type="button"
              className="sr-btn sr-btn-light"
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

function SRSReview({ stage = "mentor" }) {
  const config = STAGES[stage] || STAGES.mentor;

  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      setQueue(await config.loadQueue());
    } catch (err) {
      setError(err?.message || "Unable to load SRS documents for review.");
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  return (
    <section className="sr-page">
      <div className="sr-header">
        <div>
          <span className="sr-label">{config.label}</span>
          <h1>{config.title}</h1>
          <p>{config.description}</p>
        </div>

        <span className="sr-count">{queue.length} pending</span>
      </div>

      <div className="sr-flow">{config.flow}</div>

      {error && (
        <div className="sr-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="sr-state">Loading SRS documents...</div>
      ) : queue.length === 0 && !error ? (
        <div className="sr-state">{config.empty}</div>
      ) : (
        queue.map((srs) => (
          <ReviewCard
            key={srs._id}
            srs={srs}
            stage={stage}
            config={config}
            onReviewed={loadQueue}
          />
        ))
      )}
    </section>
  );
}

export default SRSReview;
