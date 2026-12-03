
import { useEffect, useRef, useState } from "react";
import {
  getMyApplications,
  getMyPPTs,
  getPPTConfig,
  submitOrRevisePPT,
} from "../../services/projectPPTService";

import "./StudentPPTSubmission.css";

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const STATUS_LABELS = {
  PENDING_MENTOR_REVIEW: "Pending Mentor Review",
  REVISION_REQUIRED: "Revision Required",
  PENDING_COORDINATOR_REVIEW: "Pending Coordinator Review",
  REJECTED_BY_COORDINATOR: "Rejected by Coordinator",
  APPROVED: "Approved",
};

function getArray(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.ppts)) return value.ppts;
  if (Array.isArray(value?.applications)) return value.applications;
  return [];
}

function formatFileSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(date) {
  if (!date) return "Not announced";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusClass(status) {
  if (status === "APPROVED") return "ppt-status-approved";

  if (
    status === "REVISION_REQUIRED" ||
    status === "REJECTED_BY_COORDINATOR"
  ) {
    return "ppt-status-revision";
  }

  return "ppt-status-pending";
}

function getStatusLabel(status) {
  return STATUS_LABELS[status] || "Not Submitted";
}

function StudentPPTSubmission() {
  const fileInputRef = useRef(null);

  const [application, setApplication] = useState(null);
  const [pptSubmission, setPptSubmission] = useState(null);
  const [config, setConfig] = useState(null);

  const [selectedFile, setSelectedFile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Load application, PPT submission and admin configuration.
  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const results = await Promise.allSettled([
        getMyApplications(),
        getMyPPTs(),
        getPPTConfig(),
      ]);

      const applicationResult = results[0];
      const pptResult = results[1];
      const configResult = results[2];

      if (applicationResult.status === "rejected") {
        throw applicationResult.reason;
      }

      if (pptResult.status === "rejected") {
        throw pptResult.reason;
      }

      const applications = getArray(applicationResult.value);
      const ppts = getArray(pptResult.value);

      const approvedApplication = applications.find(
        (item) => item.status === "APPROVED"
      );

      setApplication(approvedApplication || null);

      // The backend sorts submissions by updatedAt descending.
      setPptSubmission(ppts[0] || null);

      // Configuration API is not yet present in the shared backend.
      // If it returns 404 or another error, fail closed:
      // students cannot upload until the admin setting is available.
      if (configResult.status === "fulfilled") {
        setConfig(configResult.value);
      } else {
        setConfig(null);
      }
    } catch (err) {
      setError(
        err?.message || "Unable to load project PPT information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const project = application?.projectId;
  const team = application?.teamId;

  const projectTitle =
    project?.projectTitle ||
    project?.title ||
    project?.name ||
    application?.projectDetails?.title ||
    application?.projectDetails?.projectTitle ||
    "Project details unavailable";

  const teamName =
    team?.teamName ||
    team?.name ||
    team?.teamCode ||
    (typeof team === "string" ? team : null) ||
    "Team details unavailable";

  const leaderName =
    team?.leaderId?.name ||
    application?.studentId?.name ||
    "Not available";

  // Backend should return this computed flag for the logged-in student.
  // Do not infer leadership from the application owner once team
  // members are also allowed to retrieve the same application.
  const isTeamLeader =
    application?.isTeamLeader === true ||
    team?.isTeamLeader === true;

  const submissionStatus = pptSubmission?.status;
  const hasSubmission = Boolean(pptSubmission);

  const versions = [...(pptSubmission?.versions || [])].sort(
    (a, b) => (a.versionNumber || 0) - (b.versionNumber || 0)
  );

  const latestVersion = versions[versions.length - 1];

  const mentorComment =
    latestVersion?.mentorReview?.comment ||
    latestVersion?.mentorReview?.remarks ||
    "";

  const coordinatorComment =
    latestVersion?.coordinatorReview?.comment ||
    latestVersion?.coordinatorReview?.remarks ||
    "";

  const canUpload =
    config?.isSubmissionEnabled === true &&
    isTeamLeader &&
    application?.status === "APPROVED" &&
    (!hasSubmission || submissionStatus === "REVISION_REQUIRED");

  const uploadDisabledReason = (() => {
    if (!application) return "An approved project application is required.";
    if (!config) return "Submission settings are not available yet.";
    if (!config.isSubmissionEnabled) return "PPT submission has not been enabled by the admin.";
    if (!isTeamLeader) return "Only the team leader can upload or revise the PPT.";
    if (submissionStatus === "PENDING_MENTOR_REVIEW") {
      return "Your PPT is waiting for mentor review.";
    }
    if (submissionStatus === "PENDING_COORDINATOR_REVIEW") {
      return "Your PPT is waiting for coordinator review.";
    }
    if (submissionStatus === "APPROVED") {
      return "Your PPT has been approved. No further upload is required.";
    }
    return "";
  })();

  const validateFile = (file) => {
    if (!file) return false;

    const extension = file.name.split(".").pop().toLowerCase();

    if (!["ppt", "pptx"].includes(extension)) {
      setError("Please select a valid PowerPoint file (.ppt or .pptx).");
      return false;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("The PPT file size cannot exceed 20 MB.");
      return false;
    }

    setError("");
    setSuccessMessage("");
    setSelectedFile(file);

    return true;
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];

    if (file) {
      validateFile(file);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canUpload) {
      setError(uploadDisabledReason || "PPT submission is not available.");
      return;
    }

    if (!selectedFile) {
      setError("Please select your presentation first.");
      return;
    }

    if (!application?._id) {
      setError("Approved application ID could not be found.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccessMessage("");

      await submitOrRevisePPT(application._id, selectedFile);

      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setSuccessMessage(
        hasSubmission
          ? "Your revised presentation has been uploaded successfully."
          : "Your presentation has been submitted successfully."
      );

      await loadData();
    } catch (err) {
      setError(
        err?.message || "Unable to submit the presentation. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = (url, fileName) => {
    if (!url) return;

    const link = document.createElement("a");
    link.href = url;
    link.download = fileName || "Project-Presentation";
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const templateUrl = config?.templateUrl;
  const templateName = config?.templateName || "Official PPT Template";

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

  if (error && !application && !pptSubmission) {
    return (
      <section className="student-ppt-page">
        <div className="ppt-error-message">
          {error}
        </div>

        <button
          type="button"
          className="ppt-submit-button ppt-retry-button"
          onClick={loadData}
        >
          Retry
        </button>
      </section>
    );
  }

  if (!application && !pptSubmission) {
    return (
      <section className="student-ppt-page">
        <div className="ppt-page-header">
          <div>
            <h1>Project PPT Submission</h1>
            <p>Submit your team's final project presentation.</p>
          </div>
        </div>

        <div className="ppt-info-message">
          <span className="ppt-info-icon">i</span>
          <p>
            No approved project application was found. PPT submission
            will be available after your project is approved.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="student-ppt-page">
      {/* Page Header */}
      <div className="ppt-page-header">
        <div>
          <h1>Project PPT Submission</h1>
          <p>
            Download the prescribed presentation format and submit
            your team's final project presentation.
          </p>
        </div>

        <span
          className={`ppt-status-badge ${
            hasSubmission
              ? getStatusClass(submissionStatus)
              : "ppt-pending"
          }`}
        >
          {hasSubmission
            ? getStatusLabel(submissionStatus)
            : "Not Submitted"}
        </span>
      </div>

      {error && (
        <div className="ppt-error-message">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="ppt-success-message">
          {successMessage}
        </div>
      )}

      {/* Project Information */}
      <div className="ppt-card">
        <div className="ppt-card-heading">
          <div className="ppt-heading-icon">
            <span>01</span>
          </div>

          <div>
            <h2>Project Information</h2>
            <p>Your allocated project and team details</p>
          </div>
        </div>

        <div className="ppt-project-details">
          <div className="ppt-detail-item">
            <span>Project Title</span>
            <strong>{projectTitle}</strong>
          </div>

          <div className="ppt-detail-item">
            <span>Team ID</span>
            <strong>{teamName}</strong>
          </div>

          <div className="ppt-detail-item">
            <span>Team Leader</span>
            <strong>{leaderName}</strong>
          </div>

          <div className="ppt-detail-item">
            <span>Application Status</span>
            <strong>{application?.status || "Unavailable"}</strong>
          </div>
        </div>
      </div>

      {/* Admin Provided Template */}
      <div className="ppt-card">
        <div className="ppt-card-heading">
          <div className="ppt-heading-icon">
            <span>02</span>
          </div>

          <div>
            <h2>Presentation Format</h2>
            <p>
              Download the PPT format provided by the administrator
            </p>
          </div>
        </div>

        <div className="ppt-template-content">
          <div className="ppt-file-icon">
            <span>PPT</span>
          </div>

          <div className="ppt-file-info">
            <strong>{templateName}</strong>

            <span>
              {templateUrl
                ? "Admin-provided presentation format"
                : "Template will be available after admin uploads it"}
            </span>
          </div>

          {templateUrl ? (
            <button
              type="button"
              className="ppt-download-button"
              onClick={() => handleDownload(templateUrl, templateName)}
            >
              ↓ Download
            </button>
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
            All team members can view and download the presentation
            format. Please follow the prescribed format while preparing
            your project presentation.
          </p>
        </div>
      </div>

      {/* PPT Submission */}
      <div className="ppt-card">
        <div className="ppt-card-heading">
          <div className="ppt-heading-icon">
            <span>03</span>
          </div>

          <div>
            <h2>Submit Your Presentation</h2>
            <p>
              Upload the final presentation on behalf of your team
            </p>
          </div>
        </div>

        {/* Submission Deadline */}
        <div className="ppt-deadline">
          <div className="ppt-deadline-icon">◷</div>

          <div>
            <strong>Submission Deadline</strong>
            <span>{formatDate(config?.deadline)}</span>
          </div>
        </div>

        {/* Current Submission */}
        {hasSubmission && (
          <div className="ppt-submission-result">
            <div className="ppt-result-header">
              <div className="ppt-success-icon">✓</div>

              <div>
                <h3>Presentation Submission</h3>
                <p>
                  Current status: {getStatusLabel(submissionStatus)}
                </p>
              </div>
            </div>

            {latestVersion && (
              <div className="ppt-uploaded-file">
                <div className="ppt-file-icon">
                  <span>PPT</span>
                </div>

                <div className="ppt-file-info">
                  <strong>{latestVersion.fileName || "Project Presentation"}</strong>
                  <span>
                    Version {latestVersion.versionNumber || versions.length}
                    {" · "}
                    {formatFileSize(latestVersion.fileSize)}
                  </span>
                  <span>
                    Uploaded: {formatDate(latestVersion.uploadedAt)}
                  </span>
                </div>

                {latestVersion.fileUrl && (
                  <button
                    type="button"
                    className="ppt-download-button"
                    onClick={() =>
                      handleDownload(
                        latestVersion.fileUrl,
                        latestVersion.fileName
                      )
                    }
                  >
                    ↓ Download
                  </button>
                )}
              </div>
            )}

            {/* Review Feedback */}
            {mentorComment && (
              <div className="ppt-feedback">
                <strong>Mentor Feedback</strong>
                <p>{mentorComment}</p>
              </div>
            )}

            {coordinatorComment && (
              <div className="ppt-feedback">
                <strong>Coordinator Feedback</strong>
                <p>{coordinatorComment}</p>
              </div>
            )}

            <div className="ppt-submission-date">
              <strong>Last Updated:</strong>
              <span>{formatDate(pptSubmission.updatedAt)}</span>
            </div>

            {/* Version History */}
            {versions.length > 1 && (
              <div className="ppt-version-history">
                <h3>Version History</h3>

                {versions.map((version) => (
                  <div
                    className="ppt-version-item"
                    key={version.versionNumber}
                  >
                    <div>
                      <strong>
                        Version {version.versionNumber}
                      </strong>
                      <span>
                        {formatDate(version.uploadedAt)}
                      </span>
                    </div>

                    {version.fileUrl && (
                      <button
                        type="button"
                        className="ppt-download-button"
                        onClick={() =>
                          handleDownload(
                            version.fileUrl,
                            version.fileName
                          )
                        }
                      >
                        ↓ Download
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="ppt-info-message">
              <span className="ppt-info-icon">i</span>
              <p>
                All team members can view and download the submitted
                presentation and check its review status.
              </p>
            </div>
          </div>
        )}

        {/* Upload Permission */}
        {!isTeamLeader && (
          <div className="ppt-member-notice">
            <div className="ppt-info-icon">i</div>

            <div>
              <strong>Team Member Access</strong>
              <p>
                You can view and download your team's presentation.
                Only the team leader can upload or submit a revision.
              </p>
            </div>
          </div>
        )}

        {/* Leader Upload Section */}
        {isTeamLeader && (
          <form onSubmit={handleSubmit}>
            <div
              className={`ppt-upload-permission ${
                !canUpload ? "ppt-permission-disabled" : ""
              }`}
            >
              <span>{canUpload ? "✓" : "i"}</span>

              {canUpload
                ? "You are the team leader and can upload the presentation."
                : uploadDisabledReason}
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
                    {hasSubmission
                      ? "Upload Revised Presentation"
                      : "Upload Your Project Presentation"}
                  </h3>

                  <p>
                    Drag and drop your PPT file here or{" "}
                    <strong>browse files</strong>
                  </p>

                  <span className="ppt-file-restriction">
                    Accepted formats: .ppt, .pptx · Maximum size: 20 MB
                  </span>

                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".ppt,.pptx"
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
                      : hasSubmission
                        ? "Submit Revised Presentation"
                        : "Submit Presentation"}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {!config && (
          <p className="ppt-demo-note">
            Submission settings are currently unavailable. Uploading
            will remain disabled until the admin configuration is available.
          </p>
        )}
      </div>
    </section>
  );
}

export default StudentPPTSubmission;
