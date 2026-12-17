import { useCallback, useEffect, useRef, useState } from "react";
import {
  getMyPPTOverview,
  submitOrRevisePPT,
} from "../../services/projectPPTService";

import "./StudentPPTSubmission.css";

const DEFAULT_FORMATS = [".ppt", ".pptx"];
const DEFAULT_MAX_SIZE_MB = 20;

const STATUS_LABELS = {
  PENDING_MENTOR_REVIEW: "Pending Mentor Review",
  REVISION_REQUIRED: "Revision Required",
  PENDING_COORDINATOR_REVIEW: "Pending Coordinator Review",
  REJECTED_BY_COORDINATOR: "Rejected by Coordinator",
  APPROVED: "Approved",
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
  if (status === "APPROVED") return "ppt-status-approved";

  if (
    status === "REVISION_REQUIRED" ||
    status === "REJECTED_BY_COORDINATOR"
  ) {
    return "ppt-status-revision";
  }

  if (!status) return "ppt-pending";

  return "ppt-status-pending";
}

function getDecisionClass(decision) {
  if (decision === "APPROVED") return "ppt-decision-approved";
  if (decision === "REJECTED") return "ppt-decision-rejected";
  return "ppt-decision-pending";
}

function getDecisionLabel(decision) {
  if (decision === "APPROVED") return "Approved";
  if (decision === "REJECTED") return "Changes requested";
  return "Pending";
}

// State of the 4 progress steps for a submission status.
function getProgressSteps(status) {
  const labels = ["Uploaded", "Mentor Review", "Coordinator Review", "Approved"];

  let states;

  switch (status) {
    case "PENDING_MENTOR_REVIEW":
      states = ["done", "active", "todo", "todo"];
      break;
    case "REVISION_REQUIRED":
      states = ["done", "attention", "todo", "todo"];
      break;
    case "PENDING_COORDINATOR_REVIEW":
      states = ["done", "done", "active", "todo"];
      break;
    case "REJECTED_BY_COORDINATOR":
      states = ["done", "done", "attention", "todo"];
      break;
    case "APPROVED":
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
      <div className="ppt-card">
        <div className="ppt-card-heading">
          <div className="ppt-heading-icon">
            <span>01</span>
          </div>

          <div>
            <h2>Submission Timeline &amp; Format</h2>
            <p>Rules set by the administrator</p>
          </div>
        </div>

        <div className="ppt-info-message">
          <span className="ppt-info-icon">i</span>
          <p>
            The administrator has not published the PPT submission timeline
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
    phaseNote = "The administrator has closed PPT submission.";
  }

  return (
    <div className="ppt-card">
      <div className="ppt-card-heading">
        <div className="ppt-heading-icon">
          <span>01</span>
        </div>

        <div className="ppt-heading-text">
          <h2>{config.title || "Submission Timeline & Format"}</h2>
          <p>Rules and timeline set by the administrator</p>
        </div>

        <span
          className={`ppt-phase-badge ppt-phase-${(
            config.phase || "closed"
          ).toLowerCase()}`}
        >
          {PHASE_LABELS[config.phase] || "Not Configured"}
        </span>
      </div>

      {phaseNote && (
        <div className="ppt-deadline">
          <div className="ppt-deadline-icon">◷</div>

          <div>
            <strong>Submission Deadline</strong>
            <span>{formatDate(config.deadline)}</span>
            <span>{phaseNote}</span>
          </div>
        </div>
      )}

      <div className="ppt-project-details">
        <div className="ppt-detail-item">
          <span>Submission Opens</span>
          <strong>{formatDate(config.startDate)}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Submission Deadline</span>
          <strong>{formatDate(config.deadline)}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Revision Deadline</span>
          <strong>
            {config.revisionDeadline
              ? formatDate(config.revisionDeadline)
              : "Same as submission deadline"}
          </strong>
        </div>

        <div className="ppt-detail-item">
          <span>Late Submission</span>
          <strong>{config.allowLateSubmission ? "Allowed" : "Not allowed"}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Accepted Formats</span>
          <strong>{formats.join(", ")}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Maximum File Size</span>
          <strong>{config.maxFileSizeMB || DEFAULT_MAX_SIZE_MB} MB</strong>
        </div>
      </div>

      {config.instructions && (
        <div className="ppt-instructions">
          <strong>Instructions from Admin</strong>
          <p>{config.instructions}</p>
        </div>
      )}

      <div className="ppt-template-content">
        <div className="ppt-file-icon">
          <span>PPT</span>
        </div>

        <div className="ppt-file-info">
          <strong>{sample?.fileName || "Official PPT Format"}</strong>

          <span>
            {sample
              ? `Admin-provided presentation format · ${formatFileSize(
                  sample.fileSize
                )}`
              : "The sample format will appear here after the admin uploads it"}
          </span>
        </div>

        {sample?.fileUrl ? (
          <a
            className="ppt-download-button"
            href={sample.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            ↓ Download
          </a>
        ) : (
          <button
            type="button"
            className="ppt-download-button ppt-button-disabled"
            disabled
          >
            ↓ Download
          </button>
        )}
      </div>

      <div className="ppt-info-message">
        <span className="ppt-info-icon">i</span>
        <p>
          All team members can view and download the format and the submitted
          presentation. Only the team leader can upload.
        </p>
      </div>
    </div>
  );
}

/* =========================================
   One approved project and its PPT
========================================= */

function ProjectPPTCard({ item, config, index, onChanged }) {
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const { application, team, ppt, role, uploadPermission } = item;

  const isLeader = role === "LEADER";
  const canUpload = uploadPermission?.canUpload === true;
  const isRevision = uploadPermission?.mode === "REVISION" || ppt?.status === "REVISION_REQUIRED";

  const project = application?.projectId;
  const projectTitle = project?.title || "Project details unavailable";

  const status = ppt?.status;
  const versions = [...(ppt?.versions || [])].sort(
    (a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)
  );
  const currentVersion = ppt?.currentVersion || versions[0] || null;
  const reviewHistory = [...(ppt?.reviewHistory || [])].reverse();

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
        `Please select a valid presentation file (${allowedFormats.join(", ")}).`
      );
      return false;
    }

    if (file.size <= 0 || file.size > maxSizeMB * 1024 * 1024) {
      setError(`The PPT file size cannot exceed ${maxSizeMB} MB.`);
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
      setError(uploadPermission?.reason || "PPT upload is not available.");
      return;
    }

    if (!selectedFile) {
      setError("Please select your presentation first.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccessMessage("");

      await submitOrRevisePPT(application._id, selectedFile);

      setSelectedFile(null);

      if (fileInputRef.current) fileInputRef.current.value = "";

      setSuccessMessage(
        ppt
          ? "Your revised presentation has been uploaded and sent for mentor review."
          : "Your presentation has been submitted and sent for mentor review."
      );

      await onChanged();
    } catch (err) {
      setError(
        err?.message || "Unable to submit the presentation. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="ppt-card">
      <div className="ppt-card-heading">
        <div className="ppt-heading-icon">
          <span>{String(index + 2).padStart(2, "0")}</span>
        </div>

        <div className="ppt-heading-text">
          <h2>{projectTitle}</h2>
          <p>Your allocated project and its presentation</p>
        </div>

        <span
          className={`ppt-status-badge ${getStatusClass(status)}`}
        >
          {ppt ? getStatusLabel(status) : "Not Submitted"}
        </span>
      </div>

      {/* Project and team */}
      <div className="ppt-project-details">
        <div className="ppt-detail-item">
          <span>Domain</span>
          <strong>{project?.domain || "Not available"}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Mentor</span>
          <strong>{getPersonName(application?.mentorId)}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Team Leader</span>
          <strong>{getPersonName(team?.leaderId)}</strong>
        </div>

        <div className="ppt-detail-item">
          <span>Team Members</span>
          <strong>
            {(team?.memberIds || []).length
              ? team.memberIds.map(getPersonName).join(", ")
              : "No other members"}
          </strong>
        </div>

        <div className="ppt-detail-item">
          <span>Your Role</span>
          <strong>
            <span
              className={`ppt-role-badge ${
                isLeader ? "ppt-role-leader" : "ppt-role-member"
              }`}
            >
              {isLeader ? "Team Leader" : "Team Member"}
            </span>
          </strong>
        </div>
      </div>

      {/* Progress */}
      <div className="ppt-progress" aria-label="Review progress">
        {getProgressSteps(status).map((step, stepIndex) => (
          <div
            className={`ppt-progress-step ppt-step-${step.state}`}
            key={step.label}
          >
            <span className="ppt-progress-dot">
              {step.state === "done"
                ? "✓"
                : step.state === "attention"
                  ? "!"
                  : stepIndex + 1}
            </span>
            <span className="ppt-progress-label">{step.label}</span>
          </div>
        ))}
      </div>

      {error && <div className="ppt-error-message">{error}</div>}
      {successMessage && (
        <div className="ppt-success-message">{successMessage}</div>
      )}

      {/* Current submission */}
      {ppt && currentVersion && (
        <div className="ppt-submission-result">
          <div className="ppt-result-header">
            <div className="ppt-success-icon">✓</div>

            <div>
              <h3>Current Submission</h3>
              <p>Status: {getStatusLabel(status)}</p>
            </div>
          </div>

          <div className="ppt-uploaded-file">
            <div className="ppt-file-icon">
              <span>PPT</span>
            </div>

            <div className="ppt-file-info">
              <strong>{currentVersion.fileName || "Project Presentation"}</strong>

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
                className="ppt-download-button"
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
              <div className="ppt-feedback">
                <strong>Mentor Feedback</strong>
                <p>{currentVersion.mentorReview.comment}</p>
              </div>
            )}

          {currentVersion.coordinatorReview?.decision !== "PENDING" &&
            currentVersion.coordinatorReview?.comment && (
              <div className="ppt-feedback">
                <strong>Lab Coordinator Feedback</strong>
                <p>{currentVersion.coordinatorReview.comment}</p>
              </div>
            )}

          {status === "REJECTED_BY_COORDINATOR" && (
            <div className="ppt-error-message">
              The Lab Coordinator rejected this presentation. This application
              is closed and your team needs to select a new project.
            </div>
          )}

          <div className="ppt-submission-date">
            <strong>Last Updated:</strong>
            <span>{formatDate(ppt.updatedAt)}</span>
          </div>
        </div>
      )}

      {/* Upload section */}
      {!isLeader && (
        <div className="ppt-member-notice">
          <div className="ppt-info-icon">i</div>

          <div>
            <strong>Team Member Access</strong>
            <p>
              You can view and download your team's presentation and see its
              review status. Only the team leader can upload or submit a
              revision.
            </p>
          </div>
        </div>
      )}

      {isLeader && (
        <form onSubmit={handleSubmit}>
          <div
            className={`ppt-upload-permission ${
              !canUpload ? "ppt-permission-disabled" : ""
            }`}
          >
            <span>{canUpload ? "✓" : "i"}</span>

            {canUpload
              ? isRevision
                ? "The mentor requested changes. You can upload a revised presentation."
                : "You are the team leader and can upload the presentation."
              : uploadPermission?.reason || "Upload is not available right now."}
          </div>

          {canUpload && (
            <>
              <div
                className={`ppt-upload-area ${
                  uploading ? "ppt-uploading" : ""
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
                <div className="ppt-upload-icon">
                  <span>↑</span>
                </div>

                <h3>
                  {isRevision
                    ? "Upload Revised Presentation"
                    : "Upload Your Project Presentation"}
                </h3>

                <p>
                  Drag and drop your PPT file here or{" "}
                  <strong>browse files</strong>
                </p>

                <span className="ppt-file-restriction">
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
                <div className="ppt-selected-file">
                  <div className="ppt-file-icon">
                    <span>PPT</span>
                  </div>

                  <div className="ppt-file-info">
                    <strong>{selectedFile.name}</strong>
                    <span>{formatFileSize(selectedFile.size)}</span>
                  </div>

                  <button
                    type="button"
                    className="ppt-remove-button"
                    onClick={handleRemoveFile}
                    aria-label="Remove selected file"
                    disabled={uploading}
                  >
                    ×
                  </button>
                </div>
              )}

              <div className="ppt-submit-actions">
                <button
                  type="submit"
                  className="ppt-submit-button"
                  disabled={!selectedFile || uploading}
                >
                  {uploading
                    ? "Uploading..."
                    : isRevision
                      ? "Submit Revised Presentation"
                      : "Submit Presentation"}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Review history */}
      {reviewHistory.length > 0 && (
        <div className="ppt-version-history">
          <h3>Review History</h3>

          {reviewHistory.map((entry, entryIndex) => (
            <div className="ppt-history-item" key={`${entry.stage}-${entry.versionNumber}-${entryIndex}`}>
              <div className="ppt-history-top">
                <strong>
                  {entry.stage === "MENTOR" ? "Mentor" : "Lab Coordinator"}
                  {" · "}Version {entry.versionNumber}
                </strong>

                <span
                  className={`ppt-decision ${getDecisionClass(entry.decision)}`}
                >
                  {getDecisionLabel(entry.decision)}
                </span>
              </div>

              <span className="ppt-history-meta">
                {getPersonName(entry.reviewer)} · {formatDate(entry.reviewedAt)}
              </span>

              {entry.comment && <p>{entry.comment}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Version history */}
      {versions.length > 1 && (
        <div className="ppt-version-history">
          <h3>Version History</h3>

          {versions.map((version) => (
            <div className="ppt-version-item" key={version.versionNumber}>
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
                  className="ppt-download-button"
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
    </div>
  );
}

/* =========================================
   Page
========================================= */

function StudentPPTSubmission() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError("");

      const data = await getMyPPTOverview();

      setOverview(data || { config: null, items: [], pastSubmissions: [] });
    } catch (err) {
      setError(err?.message || "Unable to load project PPT information.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <section className="student-ppt-page">
        <div className="ppt-loading">
          <div className="ppt-loader"></div>
          <p>Loading project PPT information...</p>
        </div>
      </section>
    );
  }

  if (error && !overview) {
    return (
      <section className="student-ppt-page">
        <div className="ppt-error-message">{error}</div>

        <button
          type="button"
          className="ppt-submit-button ppt-retry-button"
          onClick={() => loadData()}
        >
          Retry
        </button>
      </section>
    );
  }

  const config = overview?.config || null;
  const items = overview?.items || [];
  const pastSubmissions = overview?.pastSubmissions || [];

  return (
    <section className="student-ppt-page">
      <div className="ppt-page-header">
        <div>
          <h1>Project PPT Submission</h1>
          <p>
            Download the prescribed presentation format and submit your
            team's project presentation before the deadline.
          </p>
        </div>
      </div>

      {error && <div className="ppt-error-message">{error}</div>}

      <SubmissionRules config={config} />

      {items.length === 0 ? (
        <div className="ppt-card">
          <div className="ppt-info-message ppt-info-flat">
            <span className="ppt-info-icon">i</span>
            <p>
              No approved project was found for your team. PPT submission
              becomes available after the admin gives final approval to your
              project proposal.
            </p>
          </div>
        </div>
      ) : (
        items.map((item, index) => (
          <ProjectPPTCard
            key={item.application?._id || index}
            item={item}
            config={config}
            index={index}
            onChanged={() => loadData(true)}
          />
        ))
      )}

      {pastSubmissions.length > 0 && (
        <div className="ppt-card">
          <div className="ppt-card-heading">
            <div className="ppt-heading-icon">
              <span>↺</span>
            </div>

            <div>
              <h2>Earlier Rejected Submissions</h2>
              <p>Presentations rejected by the Lab Coordinator</p>
            </div>
          </div>

          {pastSubmissions.map((past) => (
            <div className="ppt-history-item" key={past._id}>
              <div className="ppt-history-top">
                <strong>{past.projectId?.title || "Project"}</strong>

                <span className="ppt-decision ppt-decision-rejected">
                  Rejected
                </span>
              </div>

              <span className="ppt-history-meta">
                Last updated {formatDate(past.updatedAt)}
              </span>

              {past.currentVersion?.coordinatorReview?.comment && (
                <p>{past.currentVersion.coordinatorReview.comment}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default StudentPPTSubmission;
