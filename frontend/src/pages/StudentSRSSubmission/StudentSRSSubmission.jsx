import { useCallback, useEffect, useRef, useState } from "react";
import {
  getMySRSOverview,
  submitOrReviseSRS,
} from "../../services/projectSRSService";

import "./StudentSRSSubmission.css";

const DEFAULT_FORMATS = [".pdf", ".doc", ".docx"];
const DEFAULT_MAX_SIZE_MB = 10;

const STATUS_LABELS = {
  PENDING_MENTOR_REVIEW: "Pending Mentor Review",
  REVISION_REQUIRED: "Revision Required",
  PENDING_LAB_REVIEW: "Pending Lab Faculty Review",
  ACCEPTED: "Accepted",
};

const PHASE_LABELS = {
  NOT_STARTED: "Not Started",
  OPEN: "Open",
  DEADLINE_PASSED: "Deadline Passed",
  CLOSED: "Closed",
};

function formatFileSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(date, fallback = "Not announced") {
  if (!date) return fallback;

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return fallback;

  return parsedDate.toLocaleString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRemaining(end) {
  const diff = new Date(end).getTime() - Date.now();

  if (Number.isNaN(diff) || diff <= 0) return "";
  if (diff <= 60000) return "less than a minute";

  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;

  return `${minutes}m`;
}

function getStatusLabel(status) {
  return STATUS_LABELS[status] || "Not Submitted";
}

function getStatusClass(status) {
  if (status === "ACCEPTED") return "srs-status-approved";

  if (status === "REVISION_REQUIRED") {
    return "srs-status-revision";
  }

  if (!status) return "srs-pending";

  return "srs-status-pending";
}

function getDecisionClass(decision) {
  if (decision === "APPROVED") return "srs-decision-approved";
  if (decision === "REJECTED") return "srs-decision-rejected";
  return "srs-decision-pending";
}

function getDecisionLabel(decision) {
  if (decision === "APPROVED") return "Approved";
  if (decision === "REJECTED") return "Changes requested";
  return "Pending";
}

// State of the 4 progress steps for a submission status.
function getProgressSteps(status) {
  const labels = ["Uploaded", "Mentor Review", "Lab Faculty Review", "Accepted"];

  let states;

  switch (status) {
    case "PENDING_MENTOR_REVIEW":
      states = ["done", "active", "todo", "todo"];
      break;
    case "REVISION_REQUIRED":
      states = ["done", "attention", "todo", "todo"];
      break;
    case "PENDING_LAB_REVIEW":
      states = ["done", "done", "active", "todo"];
      break;
    case "ACCEPTED":
      states = ["done", "done", "done", "done"];
      break;
    default:
      states = ["active", "todo", "todo", "todo"];
  }

  return labels.map((label, index) => ({ label, state: states[index] }));
}

function getPersonName(person) {
  if (!person) return "Not available";
  if (typeof person === "string") return person;
  return person.name || person.email || "Not available";
}

/* =========================================
   Submission rules + timeline (admin defined)
========================================= */

function SubmissionRules({ config }) {
  if (!config) {
    return (
      <div className="srs-card">
        <div className="srs-card-heading">
          <div className="srs-heading-icon">
            <span>01</span>
          </div>

          <div>
            <h2>Submission Timeline &amp; Format</h2>
            <p>Rules set by the administrator</p>
          </div>
        </div>

        <div className="srs-info-message">
          <span className="srs-info-icon">i</span>
          <p>
            The administrator has not published the SRS submission timeline
            yet. Uploading will be available once it is announced.
          </p>
        </div>
      </div>
    );
  }

  const formats = config.allowedFormats?.length
    ? config.allowedFormats
    : DEFAULT_FORMATS;

  const sample = config.sampleFormat;
  const remaining =
    config.phase === "OPEN" ? formatRemaining(config.deadline) : "";

  let phaseNote = "";

  if (config.phase === "NOT_STARTED") {
    phaseNote = `Submission opens on ${formatDate(config.startDate)}.`;
  } else if (config.phase === "OPEN") {
    phaseNote = remaining ? `Time remaining: ${remaining}.` : "";
  } else if (config.phase === "DEADLINE_PASSED") {
    phaseNote = config.allowLateSubmission
      ? "The deadline has passed, but late submissions are still accepted."
      : "The submission deadline has passed.";
  } else if (config.phase === "CLOSED") {
    phaseNote = "The administrator has closed SRS submission.";
  }

  return (
    <div className="srs-card">
      <div className="srs-card-heading">
        <div className="srs-heading-icon">
          <span>01</span>
        </div>

        <div className="srs-heading-text">
          <h2>{config.title || "Submission Timeline & Format"}</h2>
          <p>Rules and timeline set by the administrator</p>
        </div>

        <span
          className={`srs-phase-badge srs-phase-${(
            config.phase || "closed"
          ).toLowerCase()}`}
        >
          {PHASE_LABELS[config.phase] || "Not Configured"}
        </span>
      </div>

      {phaseNote && (
        <div className="srs-deadline">
          <div className="srs-deadline-icon">◷</div>

          <div>
            <strong>Submission Deadline</strong>
            <span>{formatDate(config.deadline)}</span>
            <span>{phaseNote}</span>
          </div>
        </div>
      )}

      <div className="srs-project-details">
        <div className="srs-detail-item">
          <span>Submission Opens</span>
          <strong>{formatDate(config.startDate)}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Submission Deadline</span>
          <strong>{formatDate(config.deadline)}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Revision Deadline</span>
          <strong>
            {config.revisionDeadline
              ? formatDate(config.revisionDeadline)
              : "Same as submission deadline"}
          </strong>
        </div>

        <div className="srs-detail-item">
          <span>Late Submission</span>
          <strong>{config.allowLateSubmission ? "Allowed" : "Not allowed"}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Accepted Formats</span>
          <strong>{formats.join(", ")}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Maximum File Size</span>
          <strong>{config.maxFileSizeMB || DEFAULT_MAX_SIZE_MB} MB</strong>
        </div>
      </div>

      {config.instructions && (
        <div className="srs-instructions">
          <strong>Instructions from Admin</strong>
          <p>{config.instructions}</p>
        </div>
      )}

      <div className="srs-template-content">
        <div className="srs-file-icon">
          <span>DOC</span>
        </div>

        <div className="srs-file-info">
          <strong>{sample?.fileName || "Official SRS Format"}</strong>

          <span>
            {sample
              ? `Admin-provided SRS format · ${formatFileSize(
                  sample.fileSize
                )}`
              : "The sample format will appear here after the admin uploads it"}
          </span>
        </div>

        {sample?.fileUrl ? (
          <a
            className="srs-download-button"
            href={sample.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            ↓ Download
          </a>
        ) : (
          <button
            type="button"
            className="srs-download-button srs-button-disabled"
            disabled
          >
            ↓ Download
          </button>
        )}
      </div>

      <div className="srs-info-message">
        <span className="srs-info-icon">i</span>
        <p>
          All team members can view and download the format and the submitted
          SRS document. Only the team leader can upload.
        </p>
      </div>
    </div>
  );
}

/* =========================================
   One approved project and its SRS
========================================= */

function ProjectSRSCard({ item, config, index, onChanged }) {
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const { application, team, srs, role, uploadPermission } = item;

  const isLeader = role === "LEADER";
  // The SRS (and later documents) open only for teams whose PPT is approved,
  // even when the admin has enabled uploads.
  const documentsUnlocked = item.documentsUnlocked !== false;
  const canUpload = uploadPermission?.canUpload === true;
  const isRevision =
    uploadPermission?.mode === "REVISION" || srs?.status === "REVISION_REQUIRED";

  const project = application?.projectId;
  const projectTitle = project?.title || "Project details unavailable";

  const status = srs?.status;
  const versions = [...(srs?.versions || [])].sort(
    (a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)
  );
  const currentVersion = srs?.currentVersion || versions[0] || null;
  const reviewHistory = [...(srs?.reviewHistory || [])].reverse();

  const allowedFormats = config?.allowedFormats?.length
    ? config.allowedFormats
    : DEFAULT_FORMATS;
  const maxSizeMB = config?.maxFileSizeMB || DEFAULT_MAX_SIZE_MB;

  const validateFile = (file) => {
    if (!file) return false;

    const dotIndex = file.name.lastIndexOf(".");
    const extension = dotIndex >= 0 ? file.name.slice(dotIndex).toLowerCase() : "";

    if (!allowedFormats.includes(extension)) {
      setError(
        `Please select a valid SRS document (${allowedFormats.join(", ")}).`
      );
      return false;
    }

    if (file.size <= 0 || file.size > maxSizeMB * 1024 * 1024) {
      setError(`The SRS file size cannot exceed ${maxSizeMB} MB.`);
      return false;
    }

    setError("");
    setSuccessMessage("");
    setSelectedFile(file);

    return true;
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];

    if (file) validateFile(file);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setError("");

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canUpload) {
      setError(uploadPermission?.reason || "SRS upload is not available.");
      return;
    }

    if (!selectedFile) {
      setError("Please select your SRS document first.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccessMessage("");

      await submitOrReviseSRS(application._id, selectedFile);

      setSelectedFile(null);

      if (fileInputRef.current) fileInputRef.current.value = "";

      setSuccessMessage(
        srs
          ? "Your revised SRS has been uploaded and sent for mentor review."
          : "Your SRS has been submitted and sent for mentor review."
      );

      await onChanged();
    } catch (err) {
      setError(
        err?.message || "Unable to submit the SRS. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="srs-card">
      <div className="srs-card-heading">
        <div className="srs-heading-icon">
          <span>{String(index + 2).padStart(2, "0")}</span>
        </div>

        <div className="srs-heading-text">
          <h2>{projectTitle}</h2>
          <p>Your allocated project and its SRS document</p>
        </div>

        <span
          className={`srs-status-badge ${getStatusClass(status)}`}
        >
          {srs ? getStatusLabel(status) : "Not Submitted"}
        </span>
      </div>

      {/* Project and team */}
      <div className="srs-project-details">
        <div className="srs-detail-item">
          <span>Domain</span>
          <strong>{project?.domain || "Not available"}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Mentor</span>
          <strong>{getPersonName(application?.mentorId)}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Team Leader</span>
          <strong>{getPersonName(team?.leaderId)}</strong>
        </div>

        <div className="srs-detail-item">
          <span>Team Members</span>
          <strong>
            {(team?.memberIds || []).length
              ? team.memberIds.map(getPersonName).join(", ")
              : "No other members"}
          </strong>
        </div>

        <div className="srs-detail-item">
          <span>Your Role</span>
          <strong>
            <span
              className={`srs-role-badge ${
                isLeader ? "srs-role-leader" : "srs-role-member"
              }`}
            >
              {isLeader ? "Team Leader" : "Team Member"}
            </span>
          </strong>
        </div>
      </div>

      {!documentsUnlocked ? (
        <div className="srs-locked">
          <div className="srs-locked-icon" aria-hidden="true">
            !
          </div>

          <div>
            <strong>SRS is locked for your team</strong>
            <p>
              {item.lockReason ||
                "Project documents open only after your PPT is approved by the mentor and the lab faculty."}
            </p>
            <p>
              {isLeader
                ? "Once your PPT is approved, you can upload the SRS here."
                : "Once your PPT is approved, the team leader can upload the SRS and you can view it here."}
            </p>
          </div>
        </div>
      ) : (
        <>
      {/* Progress */}
      <div className="srs-progress" aria-label="Review progress">
        {getProgressSteps(status).map((step, stepIndex) => (
          <div
            className={`srs-progress-step srs-step-${step.state}`}
            key={step.label}
          >
            <span className="srs-progress-dot">
              {step.state === "done"
                ? "✓"
                : step.state === "attention"
                  ? "!"
                  : stepIndex + 1}
            </span>
            <span className="srs-progress-label">{step.label}</span>
          </div>
        ))}
      </div>

      {error && <div className="srs-error-message">{error}</div>}
      {successMessage && (
        <div className="srs-success-message">{successMessage}</div>
      )}

      {/* Current submission */}
      {srs && currentVersion && (
        <div className="srs-submission-result">
          <div className="srs-result-header">
            <div className="srs-success-icon">✓</div>

            <div>
              <h3>Current Submission</h3>
              <p>Status: {getStatusLabel(status)}</p>
            </div>
          </div>

          <div className="srs-uploaded-file">
            <div className="srs-file-icon">
              <span>DOC</span>
            </div>

            <div className="srs-file-info">
              <strong>{currentVersion.fileName || "SRS Document"}</strong>

              <span>
                Version {currentVersion.versionNumber}
                {" · "}
                {formatFileSize(currentVersion.fileSize)}
              </span>

              <span>
                Uploaded by {getPersonName(currentVersion.uploadedBy)} on{" "}
                {formatDate(currentVersion.uploadedAt)}
              </span>
            </div>

            {currentVersion.fileUrl && (
              <a
                className="srs-download-button"
                href={currentVersion.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                ↓ Download
              </a>
            )}
          </div>

          {currentVersion.mentorReview?.decision !== "PENDING" &&
            currentVersion.mentorReview?.comment && (
              <div className="srs-feedback">
                <strong>Mentor Feedback</strong>
                <p>{currentVersion.mentorReview.comment}</p>
              </div>
            )}

          {currentVersion.labReview?.decision !== "PENDING" &&
            currentVersion.labReview?.comment && (
              <div className="srs-feedback">
                <strong>Lab Faculty Feedback</strong>
                <p>{currentVersion.labReview.comment}</p>
              </div>
            )}

          {status === "ACCEPTED" && (
            <div className="srs-success-message">
              Your SRS is accepted by the mentor and the lab faculty.
            </div>
          )}

          <div className="srs-submission-date">
            <strong>Last Updated:</strong>
            <span>{formatDate(srs.updatedAt)}</span>
          </div>
        </div>
      )}

      {/* Upload section */}
      {!isLeader && (
        <div className="srs-member-notice">
          <div className="srs-info-icon">i</div>

          <div>
            <strong>Team Member Access</strong>
            <p>
              You can view and download your team's SRS document and see its
              review status. Only the team leader can upload or submit a
              revision.
            </p>
          </div>
        </div>
      )}

      {isLeader && (
        <form onSubmit={handleSubmit}>
          <div
            className={`srs-upload-permission ${
              !canUpload ? "srs-permission-disabled" : ""
            }`}
          >
            <span>{canUpload ? "✓" : "i"}</span>

            {canUpload
              ? isRevision
                ? "Changes were requested. You can upload a revised SRS document."
                : "You are the team leader and can upload the SRS document."
              : uploadPermission?.reason || "Upload is not available right now."}
          </div>

          {canUpload && (
            <>
              <div
                className={`srs-upload-area ${
                  uploading ? "srs-uploading" : ""
                }`}
                onClick={() => {
                  if (!uploading) fileInputRef.current?.click();
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();

                  if (uploading) return;

                  const file = event.dataTransfer.files?.[0];

                  if (file) validateFile(file);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (
                    (event.key === "Enter" || event.key === " ") &&
                    !uploading
                  ) {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <div className="srs-upload-icon">
                  <span>↑</span>
                </div>

                <h3>
                  {isRevision
                    ? "Upload Revised SRS"
                    : "Upload Your SRS Document"}
                </h3>

                <p>
                  Drag and drop your SRS file here or{" "}
                  <strong>browse files</strong>
                </p>

                <span className="srs-file-restriction">
                  Accepted formats: {allowedFormats.join(", ")} · Maximum size:{" "}
                  {maxSizeMB} MB
                </span>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept={allowedFormats.join(",")}
                  onChange={handleFileChange}
                  hidden
                  disabled={uploading}
                />
              </div>

              {selectedFile && (
                <div className="srs-selected-file">
                  <div className="srs-file-icon">
                    <span>DOC</span>
                  </div>

                  <div className="srs-file-info">
                    <strong>{selectedFile.name}</strong>
                    <span>{formatFileSize(selectedFile.size)}</span>
                  </div>

                  <button
                    type="button"
                    className="srs-remove-button"
                    onClick={handleRemoveFile}
                    aria-label="Remove selected file"
                    disabled={uploading}
                  >
                    ×
                  </button>
                </div>
              )}

              <div className="srs-submit-actions">
                <button
                  type="submit"
                  className="srs-submit-button"
                  disabled={!selectedFile || uploading}
                >
                  {uploading
                    ? "Uploading..."
                    : isRevision
                      ? "Submit Revised SRS"
                      : "Submit SRS"}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Review history */}
      {reviewHistory.length > 0 && (
        <div className="srs-version-history">
          <h3>Review History</h3>

          {reviewHistory.map((entry, entryIndex) => (
            <div className="srs-history-item" key={`${entry.stage}-${entry.versionNumber}-${entryIndex}`}>
              <div className="srs-history-top">
                <strong>
                  {entry.stage === "MENTOR" ? "Mentor" : "Lab Faculty"}
                  {" · "}Version {entry.versionNumber}
                </strong>

                <span
                  className={`srs-decision ${getDecisionClass(entry.decision)}`}
                >
                  {getDecisionLabel(entry.decision)}
                </span>
              </div>

              <span className="srs-history-meta">
                {getPersonName(entry.reviewer)} · {formatDate(entry.reviewedAt)}
              </span>

              {entry.comment && <p>{entry.comment}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Version history */}
      {versions.length > 1 && (
        <div className="srs-version-history">
          <h3>Version History</h3>

          {versions.map((version) => (
            <div className="srs-version-item" key={version.versionNumber}>
              <div>
                <strong>
                  Version {version.versionNumber}
                  {version.isCurrent ? " (current)" : ""}
                </strong>

                <span>
                  {version.fileName} · {formatFileSize(version.fileSize)} ·{" "}
                  {formatDate(version.uploadedAt)}
                </span>
              </div>

              {version.fileUrl && (
                <a
                  className="srs-download-button"
                  href={version.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ↓ Download
                </a>
              )}
            </div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}

/* =========================================
   Page
========================================= */

function StudentSRSSubmission() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError("");

      const data = await getMySRSOverview();

      setOverview(data || { config: null, items: [] });
    } catch (err) {
      setError(err?.message || "Unable to load project SRS information.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <section className="student-srs-page">
        <div className="srs-loading">
          <div className="srs-loader"></div>
          <p>Loading project SRS information...</p>
        </div>
      </section>
    );
  }

  if (error && !overview) {
    return (
      <section className="student-srs-page">
        <div className="srs-error-message">{error}</div>

        <button
          type="button"
          className="srs-submit-button srs-retry-button"
          onClick={() => loadData()}
        >
          Retry
        </button>
      </section>
    );
  }

  const config = overview?.config || null;
  const items = overview?.items || [];

  return (
    <section className="student-srs-page">
      <div className="srs-page-header">
        <div>
          <h1>Project SRS Submission</h1>
          <p>
            Download the prescribed SRS format and submit your team's SRS
            document before the deadline. The SRS opens for a team only after
            its PPT has been approved.
          </p>
        </div>
      </div>

      {error && <div className="srs-error-message">{error}</div>}

      <SubmissionRules config={config} />

      {items.length === 0 ? (
        <div className="srs-card">
          <div className="srs-info-message srs-info-flat">
            <span className="srs-info-icon">i</span>
            <p>
              No approved project was found for your team. SRS submission
              becomes available after the admin gives final approval to your
              project proposal and your PPT is approved.
            </p>
          </div>
        </div>
      ) : (
        items.map((item, index) => (
          <ProjectSRSCard
            key={item.application?._id || index}
            item={item}
            config={config}
            index={index}
            onChanged={() => loadData(true)}
          />
        ))
      )}

    </section>
  );
}

export default StudentSRSSubmission;
