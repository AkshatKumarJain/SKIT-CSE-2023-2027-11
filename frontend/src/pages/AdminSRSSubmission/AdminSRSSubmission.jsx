import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  deleteAdminSRSSample,
  getAdminSRSConfig,
  getAdminSRSSummary,
  getAllAdminSRS,
  saveAdminSRSConfig,
  setAdminSRSStatus,
  uploadAdminSRSSample,
} from "../../services/adminSRSService";

import "./AdminSRSSubmission.css";

const ALL_FORMATS = [".pdf", ".doc", ".docx"];
const HARD_MAX_SIZE_MB = 50;

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "submissions", label: "Student Uploads" },
  { key: "settings", label: "Timeline & Format" },
];

const STATUS_LABELS = {
  PENDING_MENTOR_REVIEW: "Pending Mentor Review",
  PENDING_LAB_REVIEW: "Pending Lab Faculty Review",
  REVISION_REQUIRED: "Revision Required",
  ACCEPTED: "Accepted",
};

const PHASE_LABELS = {
  NOT_STARTED: "Not Started",
  OPEN: "Open",
  DEADLINE_PASSED: "Deadline Passed",
  CLOSED: "Closed",
};

const EMPTY_FORM = {
  title: "SRS Submission",
  instructions: "",
  startDate: "",
  deadline: "",
  revisionDeadline: "",
  allowLateSubmission: false,
  allowedFormats: [...ALL_FORMATS],
  maxFileSizeMB: 10,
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

function idOf(value) {
  return String(value?._id ?? value ?? "");
}

function statusClass(status) {
  if (status === "ACCEPTED") return "asrs-badge-green";
  if (status === "REVISION_REQUIRED") return "asrs-badge-red";
  return "asrs-badge-blue";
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
    maxFileSizeMB: config.maxFileSizeMB || 10,
  };
}

/* =========================================
   Overview tab
========================================= */

function OverviewTab({ summary }) {
  if (!summary) {
    return (
      <div className="asrs-empty">Summary is not available right now.</div>
    );
  }

  const { counts = {}, teamsNotSubmitted = [] } = summary;

  const cards = [
    { label: "Approved Projects", value: counts.approvedProjects, tone: "navy" },
    {
      label: "Awaiting PPT Approval",
      value: counts.awaitingPPTApproval,
      tone: "orange",
    },
    { label: "Teams With Access", value: counts.eligibleTeams, tone: "navy" },
    { label: "Not Uploaded", value: counts.notSubmitted, tone: "orange" },
    { label: "Submitted", value: counts.submitted, tone: "blue" },
    { label: "Pending Mentor", value: counts.pendingMentorReview, tone: "blue" },
    {
      label: "Pending Lab Faculty",
      value: counts.pendingLabReview,
      tone: "blue",
    },
    { label: "Revision Required", value: counts.revisionRequired, tone: "red" },
    { label: "Accepted", value: counts.accepted, tone: "green" },
  ];

  return (
    <>
      <div className="asrs-stats">
        {cards.map((card) => (
          <div className={`asrs-stat asrs-stat-${card.tone}`} key={card.label}>
            <strong>{card.value ?? 0}</strong>
            <span>{card.label}</span>
          </div>
        ))}
      </div>

      <div className="asrs-card">
        <div className="asrs-card-heading">
          <div>
            <h2>Teams That Have Not Uploaded</h2>
            <p>
              Teams whose PPT is approved (so the SRS is open to them) but whose
              leader has not uploaded the SRS yet
            </p>
          </div>

          <span className="asrs-badge asrs-badge-orange">
            {teamsNotSubmitted.length}
          </span>
        </div>

        {teamsNotSubmitted.length === 0 ? (
          <div className="asrs-empty">
            Every team with an approved PPT has uploaded an SRS.
          </div>
        ) : (
          <div className="asrs-table-wrap">
            <table className="asrs-table">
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
                      <span className="asrs-sub">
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
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return submissions.filter((srs) => {
      if (statusFilter !== "ALL" && srs.status !== statusFilter) return false;
      if (!term) return true;

      const haystack = [
        srs.projectId?.title,
        personName(srs.teamId?.leaderId),
        ...(srs.teamId?.memberIds || []).map(personName),
        personName(srs.mentorId),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [submissions, statusFilter, search]);

  return (
    <div className="asrs-card">
      <div className="asrs-card-heading">
        <div>
          <h2>Student SRS Uploads</h2>
          <p>
            Every SRS document uploaded by team leaders, with versions and
            review history
          </p>
        </div>

        <span className="asrs-badge asrs-badge-blue">{filtered.length}</span>
      </div>

      <div className="asrs-filters">
        <input
          type="search"
          className="asrs-input"
          placeholder="Search by project, student or mentor"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <select
          className="asrs-input"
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
        <div className="asrs-empty">No SRS uploads match your filters.</div>
      ) : (
        filtered.map((srs) => {
          const isOpen = openId === srs._id;
          const versions = [...(srs.versions || [])].sort(
            (a, b) => b.versionNumber - a.versionNumber
          );
          const current = srs.currentVersion || versions[0];
          const history = [...(srs.reviewHistory || [])].reverse();

          return (
            <div className="asrs-row" key={srs._id}>
              <button
                type="button"
                className="asrs-row-head"
                onClick={() => setOpenId(isOpen ? "" : srs._id)}
                aria-expanded={isOpen}
              >
                <div className="asrs-row-main">
                  <strong>{srs.projectId?.title || "Project"}</strong>
                  <span>
                    Leader: {personName(srs.teamId?.leaderId)} · Mentor:{" "}
                    {personName(srs.mentorId)}
                  </span>
                </div>

                <div className="asrs-row-side">
                  <span className={`asrs-badge ${statusClass(srs.status)}`}>
                    {STATUS_LABELS[srs.status] || srs.status}
                  </span>
                  <span className="asrs-sub">
                    v{srs.latestVersionNumber} · {formatDate(srs.updatedAt)}
                  </span>
                </div>

                <span className="asrs-chevron">{isOpen ? "▲" : "▼"}</span>
              </button>

              {isOpen && (
                <div className="asrs-row-body">
                  <div className="asrs-detail-grid">
                    <div>
                      <span>Team Members</span>
                      <strong>
                        {(srs.teamId?.memberIds || []).length
                          ? srs.teamId.memberIds.map(personName).join(", ")
                          : "—"}
                      </strong>
                    </div>

                    <div>
                      <span>Current File</span>
                      <strong>{current?.fileName || "—"}</strong>
                    </div>

                    <div>
                      <span>First Submitted</span>
                      <strong>{formatDate(srs.createdAt)}</strong>
                    </div>
                  </div>

                  <div className="asrs-actions asrs-actions-left">
                    <button
                      type="button"
                      className="asrs-btn asrs-btn-light"
                      onClick={() =>
                        navigate(`/admin/project/${idOf(srs.applicationId)}`)
                      }
                    >
                      View project progress
                    </button>
                  </div>

                  <h3>Versions</h3>

                  {versions.map((version) => (
                    <div className="asrs-version" key={version.versionNumber}>
                      <div className="asrs-version-info">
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
                          {" · "}Lab Faculty:{" "}
                          {version.labReview?.decision || "PENDING"}
                        </span>
                      </div>

                      {version.fileUrl && (
                        <a
                          className="asrs-btn asrs-btn-primary"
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
                          className="asrs-history"
                          key={`${entry.stage}-${entry.versionNumber}-${index}`}
                        >
                          <strong>
                            {entry.stage === "MENTOR"
                              ? "Mentor"
                              : "Lab Faculty"}{" "}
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

      const saved = await saveAdminSRSConfig({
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

      setSuccess("SRS submission settings saved. Students can see them now.");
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

      const saved = await setAdminSRSStatus(nextStatus);

      setSuccess(
        nextStatus === "CLOSED"
          ? "SRS upload is now closed for all teams."
          : "SRS upload is enabled. Teams with an approved PPT can upload now."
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
      setError("The sample format must be a .pdf, .doc or .docx file.");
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

      const saved = await uploadAdminSRSSample(file);

      setSuccess("Sample SRS format uploaded. Students can download it now.");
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

      const saved = await deleteAdminSRSSample();

      setConfirmRemove(false);
      setSuccess("Sample SRS format removed.");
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
      {error && <div className="asrs-alert asrs-alert-error">{error}</div>}
      {success && <div className="asrs-alert asrs-alert-success">{success}</div>}

      {/* Open / close */}
      <div className="asrs-card">
        <div className="asrs-card-heading">
          <div>
            <h2>Enable SRS Upload</h2>
            <p>
              Enable SRS upload for team leaders. Even when it is enabled, a
              team can upload only after its PPT is approved. Close it at any
              time to stop all uploads, regardless of the dates below.
            </p>
          </div>

          {config && (
            <span
              className={`asrs-badge ${
                config.phase === "OPEN" ? "asrs-badge-green" : "asrs-badge-orange"
              }`}
            >
              {PHASE_LABELS[config.phase] || "—"}
            </span>
          )}
        </div>

        {config ? (
          <div className="asrs-status-row">
            <p>
              SRS upload is currently{" "}
              <strong>{config.status === "CLOSED" ? "closed" : "enabled"}</strong>{" "}
              by the admin.
            </p>

            <button
              type="button"
              className={`asrs-btn ${
                config.status === "CLOSED" ? "asrs-btn-primary" : "asrs-btn-danger"
              }`}
              onClick={handleToggleStatus}
              disabled={togglingStatus}
            >
              {togglingStatus
                ? "Updating..."
                : config.status === "CLOSED"
                  ? "Enable SRS Upload"
                  : "Close SRS Upload"}
            </button>
          </div>
        ) : (
          <div className="asrs-empty">
            Save the timeline below first. Team leaders cannot upload the SRS
            until you have configured and enabled it.
          </div>
        )}
      </div>

      {/* Timeline and rules */}
      <form className="asrs-card" onSubmit={handleSave}>
        <div className="asrs-card-heading">
          <div>
            <h2>Timeline &amp; Upload Rules</h2>
            <p>These settings apply to every team</p>
          </div>
        </div>

        <div className="asrs-form-grid">
          <label className="asrs-field asrs-field-full">
            <span>Submission Title</span>
            <input
              className="asrs-input"
              type="text"
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              maxLength={150}
            />
          </label>

          <label className="asrs-field">
            <span>Opens On</span>
            <input
              className="asrs-input"
              type="datetime-local"
              value={form.startDate}
              onChange={(event) => updateField("startDate", event.target.value)}
            />
          </label>

          <label className="asrs-field">
            <span>Submission Deadline</span>
            <input
              className="asrs-input"
              type="datetime-local"
              value={form.deadline}
              onChange={(event) => updateField("deadline", event.target.value)}
            />
          </label>

          <label className="asrs-field">
            <span>Revision Deadline (optional)</span>
            <input
              className="asrs-input"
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

          <label className="asrs-field">
            <span>Maximum File Size (MB)</span>
            <input
              className="asrs-input"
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

          <div className="asrs-field">
            <span>Allowed File Formats</span>
            <div className="asrs-checks">
              {ALL_FORMATS.map((format) => (
                <label className="asrs-check" key={format}>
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

          <div className="asrs-field">
            <span>Late Submission</span>
            <label className="asrs-check">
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

          <label className="asrs-field asrs-field-full">
            <span>Instructions for Students</span>
            <textarea
              className="asrs-input asrs-textarea"
              rows={5}
              value={form.instructions}
              onChange={(event) =>
                updateField("instructions", event.target.value)
              }
              placeholder="Slide count, required sections, naming rules..."
            />
          </label>
        </div>

        <div className="asrs-actions">
          <button
            type="submit"
            className="asrs-btn asrs-btn-primary"
            disabled={saving}
          >
            {saving ? "Saving..." : config ? "Update Settings" : "Save Settings"}
          </button>
        </div>
      </form>

      {/* Sample format */}
      <div className="asrs-card">
        <div className="asrs-card-heading">
          <div>
            <h2>Sample SRS Format</h2>
            <p>The template students must follow. All team members can download it.</p>
          </div>
        </div>

        {!config ? (
          <div className="asrs-empty">
            Save the timeline and rules first, then upload the sample format.
          </div>
        ) : (
          <>
            <div className="asrs-sample">
              <div className="asrs-file-icon">DOC</div>

              <div className="asrs-sample-info">
                <strong>{sample?.fileName || "No sample format uploaded"}</strong>
                <span>
                  {sample
                    ? `${formatFileSize(sample.fileSize)} · uploaded ${formatDate(
                        sample.uploadedAt
                      )}`
                    : "Upload a .pdf, .doc or .docx file for students to download"}
                </span>
              </div>

              {sample?.fileUrl && (
                <a
                  className="asrs-btn asrs-btn-light"
                  href={sample.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ↓ Download
                </a>
              )}
            </div>

            <div className="asrs-actions asrs-actions-left">
              <button
                type="button"
                className="asrs-btn asrs-btn-primary"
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
                  className="asrs-btn asrs-btn-danger-outline"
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
                    className="asrs-btn asrs-btn-danger"
                    onClick={handleRemoveSample}
                    disabled={sampleBusy}
                  >
                    Yes, remove it
                  </button>
                  <button
                    type="button"
                    className="asrs-btn asrs-btn-light"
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

function AdminSRSSubmission() {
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
          getAdminSRSConfig(),
          getAdminSRSSummary(),
          getAllAdminSRS(),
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
      setError(err?.message || "Unable to load SRS submission data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <section className="admin-srs-page">
        <div className="asrs-loading">
          <div className="asrs-loader"></div>
          <p>Loading SRS submission data...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-srs-page">
      <div className="asrs-page-header">
        <div>
          <h1>SRS Submission</h1>
          <p>
            Enable SRS upload, set its timeline and format, and monitor what
            each team has uploaded. Teams get access only after their PPT is
            approved.
          </p>
        </div>

        <div className="asrs-header-actions">
          {config && (
            <span
              className={`asrs-badge ${
                config.phase === "OPEN" ? "asrs-badge-green" : "asrs-badge-orange"
              }`}
            >
              {PHASE_LABELS[config.phase] || "—"}
            </span>
          )}

          <button
            type="button"
            className="asrs-btn asrs-btn-light"
            onClick={loadData}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && <div className="asrs-alert asrs-alert-error">{error}</div>}

      {!config && (
        <div className="asrs-alert asrs-alert-info">
          SRS submission has not been configured yet. Open the "Timeline &amp;
          Format" tab to set the dates and rules, then enable it.
        </div>
      )}

      <div className="asrs-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`asrs-tab ${activeTab === tab.key ? "active" : ""}`}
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
            getAdminSRSSummary().then(setSummary).catch(() => {});
          }}
        />
      )}
    </section>
  );
}

export default AdminSRSSubmission;
