import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  deleteAdminPPTSample,
  getAdminPPTConfig,
  getAdminPPTSummary,
  getAllAdminPPTs,
  saveAdminPPTConfig,
  setAdminPPTStatus,
  uploadAdminPPTSample,
} from "../../services/adminPPTService";

import "./AdminPPTSubmission.css";

const ALL_FORMATS = [".ppt", ".pptx"];
const HARD_MAX_SIZE_MB = 100;

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "submissions", label: "Student Uploads" },
  { key: "settings", label: "Timeline & Format" },
];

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

const EMPTY_FORM = {
  title: "Project PPT Submission",
  instructions: "",
  startDate: "",
  deadline: "",
  revisionDeadline: "",
  allowLateSubmission: false,
  allowedFormats: [...ALL_FORMATS],
  maxFileSizeMB: 20,
};

function pad(value) {
  return String(value).padStart(2, "0");
}

// ISO date -> value accepted by <input type="datetime-local">
function toLocalInput(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(value, fallback = "Not set") {
  if (!value) return fallback;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return fallback;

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

function statusClass(status) {
  if (status === "APPROVED") return "appt-badge-green";
  if (status === "REVISION_REQUIRED" || status === "REJECTED_BY_COORDINATOR")
    return "appt-badge-red";
  return "appt-badge-blue";
}

function configToForm(config) {
  if (!config) return { ...EMPTY_FORM };

  return {
    title: config.title || EMPTY_FORM.title,
    instructions: config.instructions || "",
    startDate: toLocalInput(config.startDate),
    deadline: toLocalInput(config.deadline),
    revisionDeadline: toLocalInput(config.revisionDeadline),
    allowLateSubmission: Boolean(config.allowLateSubmission),
    allowedFormats: config.allowedFormats?.length
      ? [...config.allowedFormats]
      : [...ALL_FORMATS],
    maxFileSizeMB: config.maxFileSizeMB || 20,
  };
}

/* =========================================
   Overview tab
========================================= */

function OverviewTab({ summary }) {
  if (!summary) {
    return (
      <div className="appt-empty">Summary is not available right now.</div>
    );
  }

  const { counts = {}, teamsNotSubmitted = [] } = summary;

  const cards = [
    { label: "Approved Projects", value: counts.approvedProjects, tone: "navy" },
    { label: "Not Submitted", value: counts.notSubmitted, tone: "orange" },
    { label: "Submitted", value: counts.submitted, tone: "blue" },
    { label: "Pending Mentor", value: counts.pendingMentorReview, tone: "blue" },
    {
      label: "Pending Coordinator",
      value: counts.pendingCoordinatorReview,
      tone: "blue",
    },
    { label: "Revision Required", value: counts.revisionRequired, tone: "red" },
    {
      label: "Rejected by Coordinator",
      value: counts.rejectedByCoordinator,
      tone: "red",
    },
    { label: "Fully Approved", value: counts.fullyAllocated, tone: "green" },
  ];

  return (
    <>
      <div className="appt-stats">
        {cards.map((card) => (
          <div className={`appt-stat appt-stat-${card.tone}`} key={card.label}>
            <strong>{card.value ?? 0}</strong>
            <span>{card.label}</span>
          </div>
        ))}
      </div>

      <div className="appt-card">
        <div className="appt-card-heading">
          <div>
            <h2>Teams That Have Not Uploaded</h2>
            <p>Approved projects whose team leader has not submitted a PPT yet</p>
          </div>

          <span className="appt-badge appt-badge-orange">
            {teamsNotSubmitted.length}
          </span>
        </div>

        {teamsNotSubmitted.length === 0 ? (
          <div className="appt-empty">
            Every team with an approved project has uploaded a PPT.
          </div>
        ) : (
          <div className="appt-table-wrap">
            <table className="appt-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Team Leader</th>
                  <th>Team Members</th>
                  <th>Mentor</th>
                </tr>
              </thead>

              <tbody>
                {teamsNotSubmitted.map((application) => (
                  <tr key={application._id}>
                    <td>
                      <strong>{application.projectId?.title || "—"}</strong>
                      <span className="appt-sub">
                        {application.projectId?.domain || ""}
                      </span>
                    </td>
                    <td>{personName(application.teamId?.leaderId)}</td>
                    <td>
                      {(application.teamId?.memberIds || []).length
                        ? application.teamId.memberIds.map(personName).join(", ")
                        : "—"}
                    </td>
                    <td>{personName(application.mentorId)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

/* =========================================
   Student uploads tab
========================================= */

function SubmissionsTab({ submissions }) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return submissions.filter((ppt) => {
      if (statusFilter !== "ALL" && ppt.status !== statusFilter) return false;
      if (!term) return true;

      const haystack = [
        ppt.projectId?.title,
        personName(ppt.teamId?.leaderId),
        ...(ppt.teamId?.memberIds || []).map(personName),
        personName(ppt.mentorId),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [submissions, statusFilter, search]);

  return (
    <div className="appt-card">
      <div className="appt-card-heading">
        <div>
          <h2>Student PPT Uploads</h2>
          <p>
            Every presentation uploaded by team leaders, with versions and
            review history
          </p>
        </div>

        <span className="appt-badge appt-badge-blue">{filtered.length}</span>
      </div>

      <div className="appt-filters">
        <input
          type="search"
          className="appt-input"
          placeholder="Search by project, student or mentor"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <select
          className="appt-input"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="appt-empty">No PPT uploads match your filters.</div>
      ) : (
        filtered.map((ppt) => {
          const isOpen = openId === ppt._id;
          const versions = [...(ppt.versions || [])].sort(
            (a, b) => b.versionNumber - a.versionNumber
          );
          const current = ppt.currentVersion || versions[0];
          const history = [...(ppt.reviewHistory || [])].reverse();

          return (
            <div className="appt-row" key={ppt._id}>
              <button
                type="button"
                className="appt-row-head"
                onClick={() => setOpenId(isOpen ? "" : ppt._id)}
                aria-expanded={isOpen}
              >
                <div className="appt-row-main">
                  <strong>{ppt.projectId?.title || "Project"}</strong>
                  <span>
                    Leader: {personName(ppt.teamId?.leaderId)} · Mentor:{" "}
                    {personName(ppt.mentorId)}
                  </span>
                </div>

                <div className="appt-row-side">
                  <span className={`appt-badge ${statusClass(ppt.status)}`}>
                    {STATUS_LABELS[ppt.status] || ppt.status}
                  </span>
                  <span className="appt-sub">
                    v{ppt.latestVersionNumber} · {formatDate(ppt.updatedAt)}
                  </span>
                </div>

                <span className="appt-chevron">{isOpen ? "▲" : "▼"}</span>
              </button>

              {isOpen && (
                <div className="appt-row-body">
                  <div className="appt-detail-grid">
                    <div>
                      <span>Team Members</span>
                      <strong>
                        {(ppt.teamId?.memberIds || []).length
                          ? ppt.teamId.memberIds.map(personName).join(", ")
                          : "—"}
                      </strong>
                    </div>

                    <div>
                      <span>Current File</span>
                      <strong>{current?.fileName || "—"}</strong>
                    </div>

                    <div>
                      <span>First Submitted</span>
                      <strong>{formatDate(ppt.createdAt)}</strong>
                    </div>
                  </div>

                  <h3>Versions</h3>

                  {versions.map((version) => (
                    <div className="appt-version" key={version.versionNumber}>
                      <div className="appt-version-info">
                        <strong>
                          Version {version.versionNumber}
                          {version.isCurrent ? " (current)" : ""}
                        </strong>
                        <span>
                          {version.fileName} · {formatFileSize(version.fileSize)}{" "}
                          · {formatDate(version.uploadedAt)} · by{" "}
                          {personName(version.uploadedBy)}
                        </span>
                        <span>
                          Mentor: {version.mentorReview?.decision || "PENDING"}
                          {" · "}Coordinator:{" "}
                          {version.coordinatorReview?.decision || "PENDING"}
                        </span>
                      </div>

                      {version.fileUrl && (
                        <a
                          className="appt-btn appt-btn-primary"
                          href={version.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          ↓ Download
                        </a>
                      )}
                    </div>
                  ))}

                  {history.length > 0 && (
                    <>
                      <h3>Review History</h3>

                      {history.map((entry, index) => (
                        <div
                          className="appt-history"
                          key={`${entry.stage}-${entry.versionNumber}-${index}`}
                        >
                          <strong>
                            {entry.stage === "MENTOR"
                              ? "Mentor"
                              : "Lab Coordinator"}{" "}
                            · Version {entry.versionNumber} ·{" "}
                            {entry.decision === "APPROVED"
                              ? "Approved"
                              : "Rejected"}
                          </strong>
                          <span>
                            {personName(entry.reviewer)} ·{" "}
                            {formatDate(entry.reviewedAt)}
                          </span>
                          {entry.comment && <p>{entry.comment}</p>}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

/* =========================================
   Settings tab (timeline, format, sample)
========================================= */

function SettingsTab({ config, onConfigChanged }) {
  const sampleInputRef = useRef(null);

  const [form, setForm] = useState(() => configToForm(config));
  const [saving, setSaving] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const updateField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setSuccess("");
  };

  const toggleFormat = (format) => {
    setForm((previous) => {
      const has = previous.allowedFormats.includes(format);

      return {
        ...previous,
        allowedFormats: has
          ? previous.allowedFormats.filter((item) => item !== format)
          : [...previous.allowedFormats, format],
      };
    });
    setSuccess("");
  };

  const validateForm = () => {
    if (!form.title.trim()) return "Submission title is required.";
    if (!form.startDate) return "Start date and time is required.";
    if (!form.deadline) return "Deadline date and time is required.";

    const start = new Date(form.startDate).getTime();
    const deadline = new Date(form.deadline).getTime();

    if (deadline <= start) return "The deadline must be after the start date.";

    if (form.revisionDeadline) {
      const revision = new Date(form.revisionDeadline).getTime();

      if (revision < deadline)
        return "The revision deadline cannot be before the submission deadline.";
    }

    if (form.allowedFormats.length === 0)
      return "Select at least one allowed file format.";

    const size = Number(form.maxFileSizeMB);

    if (!Number.isFinite(size) || size < 1 || size > HARD_MAX_SIZE_MB)
      return `Maximum file size must be between 1 and ${HARD_MAX_SIZE_MB} MB.`;

    return "";
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      setSuccess("");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const saved = await saveAdminPPTConfig({
        title: form.title.trim(),
        instructions: form.instructions.trim(),
        startDate: new Date(form.startDate).toISOString(),
        deadline: new Date(form.deadline).toISOString(),
        revisionDeadline: form.revisionDeadline
          ? new Date(form.revisionDeadline).toISOString()
          : null,
        allowLateSubmission: form.allowLateSubmission,
        allowedFormats: form.allowedFormats,
        maxFileSizeMB: Number(form.maxFileSizeMB),
      });

      setSuccess("PPT submission settings saved. Students can see them now.");
      onConfigChanged(saved);
    } catch (err) {
      setError(err?.message || "Unable to save the settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!config) return;

    const nextStatus = config.status === "CLOSED" ? "OPEN" : "CLOSED";

    try {
      setTogglingStatus(true);
      setError("");
      setSuccess("");

      const saved = await setAdminPPTStatus(nextStatus);

      setSuccess(
        nextStatus === "CLOSED"
          ? "PPT submission is now closed for all students."
          : "PPT submission has been re-opened."
      );
      onConfigChanged(saved);
    } catch (err) {
      setError(err?.message || "Unable to change the submission status.");
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleSampleSelected = async (event) => {
    const file = event.target.files?.[0];

    if (sampleInputRef.current) sampleInputRef.current.value = "";

    if (!file) return;

    const lower = file.name.toLowerCase();

    if (!ALL_FORMATS.some((format) => lower.endsWith(format))) {
      setError("The sample format must be a .ppt or .pptx file.");
      return;
    }

    if (file.size > HARD_MAX_SIZE_MB * 1024 * 1024) {
      setError(`The sample file cannot exceed ${HARD_MAX_SIZE_MB} MB.`);
      return;
    }

    try {
      setSampleBusy(true);
      setError("");
      setSuccess("");

      const saved = await uploadAdminPPTSample(file);

      setSuccess("Sample PPT format uploaded. Students can download it now.");
      onConfigChanged(saved);
    } catch (err) {
      setError(err?.message || "Unable to upload the sample format.");
    } finally {
      setSampleBusy(false);
    }
  };

  const handleRemoveSample = async () => {
    try {
      setSampleBusy(true);
      setError("");
      setSuccess("");

      const saved = await deleteAdminPPTSample();

      setConfirmRemove(false);
      setSuccess("Sample PPT format removed.");
      onConfigChanged(saved);
    } catch (err) {
      setError(err?.message || "Unable to remove the sample format.");
    } finally {
      setSampleBusy(false);
    }
  };

  const sample = config?.sampleFormat;

  return (
    <>
      {error && <div className="appt-alert appt-alert-error">{error}</div>}
      {success && <div className="appt-alert appt-alert-success">{success}</div>}

      {/* Open / close */}
      <div className="appt-card">
        <div className="appt-card-heading">
          <div>
            <h2>Submission Status</h2>
            <p>
              Close submission at any time to stop all uploads, regardless of
              the dates below
            </p>
          </div>

          {config && (
            <span
              className={`appt-badge ${
                config.phase === "OPEN" ? "appt-badge-green" : "appt-badge-orange"
              }`}
            >
              {PHASE_LABELS[config.phase] || "—"}
            </span>
          )}
        </div>

        {config ? (
          <div className="appt-status-row">
            <p>
              Submission is currently{" "}
              <strong>{config.status === "CLOSED" ? "closed" : "open"}</strong>{" "}
              by the admin.
            </p>

            <button
              type="button"
              className={`appt-btn ${
                config.status === "CLOSED" ? "appt-btn-primary" : "appt-btn-danger"
              }`}
              onClick={handleToggleStatus}
              disabled={togglingStatus}
            >
              {togglingStatus
                ? "Updating..."
                : config.status === "CLOSED"
                  ? "Re-open Submission"
                  : "Close Submission"}
            </button>
          </div>
        ) : (
          <div className="appt-empty">
            Save the timeline below first. Students cannot upload until the
            admin has configured the submission.
          </div>
        )}
      </div>

      {/* Timeline and rules */}
      <form className="appt-card" onSubmit={handleSave}>
        <div className="appt-card-heading">
          <div>
            <h2>Timeline &amp; Upload Rules</h2>
            <p>These settings apply to every team</p>
          </div>
        </div>

        <div className="appt-form-grid">
          <label className="appt-field appt-field-full">
            <span>Submission Title</span>
            <input
              className="appt-input"
              type="text"
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              maxLength={150}
            />
          </label>

          <label className="appt-field">
            <span>Opens On</span>
            <input
              className="appt-input"
              type="datetime-local"
              value={form.startDate}
              onChange={(event) => updateField("startDate", event.target.value)}
            />
          </label>

          <label className="appt-field">
            <span>Submission Deadline</span>
            <input
              className="appt-input"
              type="datetime-local"
              value={form.deadline}
              onChange={(event) => updateField("deadline", event.target.value)}
            />
          </label>

          <label className="appt-field">
            <span>Revision Deadline (optional)</span>
            <input
              className="appt-input"
              type="datetime-local"
              value={form.revisionDeadline}
              onChange={(event) =>
                updateField("revisionDeadline", event.target.value)
              }
            />
            <small>
              Last date for the leader to upload a revision after mentor
              feedback. Leave empty for no limit.
            </small>
          </label>

          <label className="appt-field">
            <span>Maximum File Size (MB)</span>
            <input
              className="appt-input"
              type="number"
              min="1"
              max={HARD_MAX_SIZE_MB}
              value={form.maxFileSizeMB}
              onChange={(event) =>
                updateField("maxFileSizeMB", event.target.value)
              }
            />
            <small>Between 1 and {HARD_MAX_SIZE_MB} MB.</small>
          </label>

          <div className="appt-field">
            <span>Allowed File Formats</span>
            <div className="appt-checks">
              {ALL_FORMATS.map((format) => (
                <label className="appt-check" key={format}>
                  <input
                    type="checkbox"
                    checked={form.allowedFormats.includes(format)}
                    onChange={() => toggleFormat(format)}
                  />
                  {format}
                </label>
              ))}
            </div>
          </div>

          <div className="appt-field">
            <span>Late Submission</span>
            <label className="appt-check">
              <input
                type="checkbox"
                checked={form.allowLateSubmission}
                onChange={(event) =>
                  updateField("allowLateSubmission", event.target.checked)
                }
              />
              Accept first uploads after the deadline
            </label>
          </div>

          <label className="appt-field appt-field-full">
            <span>Instructions for Students</span>
            <textarea
              className="appt-input appt-textarea"
              rows={5}
              value={form.instructions}
              onChange={(event) =>
                updateField("instructions", event.target.value)
              }
              placeholder="Slide count, required sections, naming rules..."
            />
          </label>
        </div>

        <div className="appt-actions">
          <button
            type="submit"
            className="appt-btn appt-btn-primary"
            disabled={saving}
          >
            {saving ? "Saving..." : config ? "Update Settings" : "Save Settings"}
          </button>
        </div>
      </form>

      {/* Sample format */}
      <div className="appt-card">
        <div className="appt-card-heading">
          <div>
            <h2>Sample PPT Format</h2>
            <p>The template students must follow. All team members can download it.</p>
          </div>
        </div>

        {!config ? (
          <div className="appt-empty">
            Save the timeline and rules first, then upload the sample format.
          </div>
        ) : (
          <>
            <div className="appt-sample">
              <div className="appt-file-icon">PPT</div>

              <div className="appt-sample-info">
                <strong>{sample?.fileName || "No sample format uploaded"}</strong>
                <span>
                  {sample
                    ? `${formatFileSize(sample.fileSize)} · uploaded ${formatDate(
                        sample.uploadedAt
                      )}`
                    : "Upload a .ppt or .pptx file for students to download"}
                </span>
              </div>

              {sample?.fileUrl && (
                <a
                  className="appt-btn appt-btn-light"
                  href={sample.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ↓ Download
                </a>
              )}
            </div>

            <div className="appt-actions appt-actions-left">
              <button
                type="button"
                className="appt-btn appt-btn-primary"
                onClick={() => sampleInputRef.current?.click()}
                disabled={sampleBusy}
              >
                {sampleBusy
                  ? "Please wait..."
                  : sample
                    ? "Replace Sample"
                    : "Upload Sample"}
              </button>

              {sample && !confirmRemove && (
                <button
                  type="button"
                  className="appt-btn appt-btn-danger-outline"
                  onClick={() => setConfirmRemove(true)}
                  disabled={sampleBusy}
                >
                  Remove
                </button>
              )}

              {sample && confirmRemove && (
                <>
                  <button
                    type="button"
                    className="appt-btn appt-btn-danger"
                    onClick={handleRemoveSample}
                    disabled={sampleBusy}
                  >
                    Yes, remove it
                  </button>
                  <button
                    type="button"
                    className="appt-btn appt-btn-light"
                    onClick={() => setConfirmRemove(false)}
                    disabled={sampleBusy}
                  >
                    Cancel
                  </button>
                </>
              )}

              <input
                type="file"
                ref={sampleInputRef}
                accept={ALL_FORMATS.join(",")}
                onChange={handleSampleSelected}
                hidden
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}

/* =========================================
   Page
========================================= */

function AdminPPTSubmission() {
  const [activeTab, setActiveTab] = useState("overview");

  const [config, setConfig] = useState(null);
  const [summary, setSummary] = useState(null);
  const [submissions, setSubmissions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [configResult, summaryResult, submissionsResult] =
        await Promise.allSettled([
          getAdminPPTConfig(),
          getAdminPPTSummary(),
          getAllAdminPPTs(),
        ]);

      if (configResult.status === "rejected") throw configResult.reason;

      setConfig(configResult.value || null);
      setSummary(
        summaryResult.status === "fulfilled" ? summaryResult.value : null
      );
      setSubmissions(
        submissionsResult.status === "fulfilled" ? submissionsResult.value : []
      );

      if (summaryResult.status === "rejected") throw summaryResult.reason;
      if (submissionsResult.status === "rejected")
        throw submissionsResult.reason;
    } catch (err) {
      setError(err?.message || "Unable to load PPT submission data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <section className="admin-ppt-page">
        <div className="appt-loading">
          <div className="appt-loader"></div>
          <p>Loading PPT submission data...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-ppt-page">
      <div className="appt-page-header">
        <div>
          <h1>PPT Submission</h1>
          <p>
            Set the timeline and format for project presentations and monitor
            what each team has uploaded.
          </p>
        </div>

        <div className="appt-header-actions">
          {config && (
            <span
              className={`appt-badge ${
                config.phase === "OPEN" ? "appt-badge-green" : "appt-badge-orange"
              }`}
            >
              {PHASE_LABELS[config.phase] || "—"}
            </span>
          )}

          <button
            type="button"
            className="appt-btn appt-btn-light"
            onClick={loadData}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && <div className="appt-alert appt-alert-error">{error}</div>}

      {!config && (
        <div className="appt-alert appt-alert-info">
          PPT submission has not been configured yet. Open the "Timeline &amp;
          Format" tab to set the dates and rules.
        </div>
      )}

      <div className="appt-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`appt-tab ${activeTab === tab.key ? "active" : ""}`}
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && <OverviewTab summary={summary} />}

      {activeTab === "submissions" && (
        <SubmissionsTab submissions={submissions} />
      )}

      {activeTab === "settings" && (
        <SettingsTab
          config={config}
          onConfigChanged={(saved) => {
            setConfig(saved);
            getAdminPPTSummary().then(setSummary).catch(() => {});
          }}
        />
      )}
    </section>
  );
}

export default AdminPPTSubmission;
