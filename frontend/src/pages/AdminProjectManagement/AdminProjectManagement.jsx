
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAllApplications,
  submitAdminDecision,
} from "../../services/adminApplicationService";
import "./AdminProjectManagement.css";

const STATUS_LABELS = {
  ADMIN_REVIEW: "Admin Review",
  MENTOR_REVIEW: "Mentor Review",
  FACULTY_REVIEW: "Faculty Review",
  ADMIN_FINAL_REVIEW: "Final Admin Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

const SOURCE_LABELS = {
  OWN_IDEA: "Student Idea",
  FACULTY_PROJECT: "Faculty Project",
  PROJECT_BANK: "Project Bank",
};

const getId = (value) => {
  if (!value) return "";
  return typeof value === "object" ? value._id || value.id || "" : value;
};

const getName = (value, fallback = "Not assigned") => {
  if (!value) return fallback;
  if (typeof value === "string") return value;
  return value.name || fallback;
};

const getProjectTitle = (application) =>
  application.projectId?.title ||
  application.projectDetails?.title ||
  "Untitled project";

const getTeamMembers = (team) => {
  if (!team) return [];

  const leader = team.leaderId ? [team.leaderId] : [];
  const members = Array.isArray(team.memberIds) ? team.memberIds : [];
  const all = [...leader, ...members];

  const seen = new Set();

  return all.filter((member) => {
    const id = getId(member);

    if (!id || seen.has(id)) return false;

    seen.add(id);
    return true;
  });
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function StatusPill({ status }) {
  return (
    <span
      className={`apm-status apm-status-${String(
        status || "unknown"
      ).toLowerCase()}`}
    >
      {STATUS_LABELS[status] || status || "Unknown"}
    </span>
  );
}

function DetailRow({ label, children }) {
  return (
    <div className="apm-detail-row">
      <span>{label}</span>
      <strong>{children || "—"}</strong>
    </div>
  );
}

function AdminProjectManagement() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selected, setSelected] = useState(null);
  const [decisionComment, setDecisionComment] = useState("");
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const result = await getAllApplications();
      setApplications(Array.isArray(result) ? result : []);
    } catch (error) {
      setLoadError(
        error.message || "Unable to load project applications."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase();

    return applications.filter((application) => {
      const student = getName(application.studentId, "");
      const mentor = getName(application.mentorId, "");
      const project = getProjectTitle(application);

      const teamMembers = getTeamMembers(application.teamId)
        .map((member) => getName(member, ""))
        .join(" ");

      const matchesSearch =
        !query ||
        [project, student, mentor, teamMembers, application._id]
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesSource =
        sourceFilter === "ALL" ||
        application.source === sourceFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        application.status === statusFilter;

      return matchesSearch && matchesSource && matchesStatus;
    });
  }, [applications, search, sourceFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      total: applications.length,

      waiting: applications.filter((item) =>
        ["ADMIN_REVIEW", "ADMIN_FINAL_REVIEW"].includes(item.status)
      ).length,

      approved: applications.filter(
        (item) => item.status === "APPROVED"
      ).length,

      rejected: applications.filter(
        (item) => item.status === "REJECTED"
      ).length,
    }),
    [applications]
  );

  const openDetails = (application) => {
    setSelected(application);
    setDecisionComment("");
    setDecisionError("");
  };

  const submitDecision = async (approved) => {
    if (
      !selected ||
      !["ADMIN_REVIEW", "ADMIN_FINAL_REVIEW"].includes(
        selected.status
      )
    ) {
      return;
    }

    if (!approved && !decisionComment.trim()) {
      setDecisionError(
        "Please provide a reason before rejecting this application."
      );
      return;
    }

    setDecisionLoading(true);
    setDecisionError("");

    try {
      await submitAdminDecision(
        getId(selected),
        selected.status,
        approved,
        decisionComment
      );

      setSelected(null);
      setDecisionComment("");

      await loadApplications();
    } catch (error) {
      setDecisionError(
        error.message || "Unable to submit the decision."
      );
    } finally {
      setDecisionLoading(false);
    }
  };

  const selectedTeam = getTeamMembers(selected?.teamId);

  const selectedProject =
    selected?.projectId || selected?.projectDetails || {};

  const isAdminStage = [
    "ADMIN_REVIEW",
    "ADMIN_FINAL_REVIEW",
  ].includes(selected?.status);

  return (
    <div className="admin-project-management">
      <div className="apm-heading">
        <div>
          <p className="apm-eyebrow">ADMIN WORKSPACE</p>
          <h1>Project Applications</h1>
          <p className="apm-subtitle">
            Review student applications and track every approval stage.
          </p>
        </div>

        <button
          className="apm-refresh"
          type="button"
          onClick={loadApplications}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="apm-stats">
        <div className="apm-stat-card">
          <span>Total applications</span>
          <strong>{stats.total}</strong>
        </div>

        <div className="apm-stat-card">
          <span>Awaiting admin</span>
          <strong>{stats.waiting}</strong>
        </div>

        <div className="apm-stat-card">
          <span>Approved</span>
          <strong>{stats.approved}</strong>
        </div>

        <div className="apm-stat-card">
          <span>Rejected</span>
          <strong>{stats.rejected}</strong>
        </div>
      </div>

      <section className="apm-panel">
        <div className="apm-panel-heading">
          <div>
            <h2>All applications</h2>
            <p>
              Choose an application to view its complete details.
            </p>
          </div>

          <span className="apm-count">
            {filteredApplications.length} results
          </span>
        </div>

        <div className="apm-filters">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search project, student, mentor or ID"
            aria-label="Search applications"
          />

          <select
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value)}
          >
            <option value="ALL">All sources</option>
            <option value="OWN_IDEA">Student Idea</option>
            <option value="FACULTY_PROJECT">Faculty Project</option>
            <option value="PROJECT_BANK">Project Bank</option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>

            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {loadError && (
          <div className="apm-alert apm-alert-error">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="apm-state">
            Loading project applications...
          </div>
        ) : filteredApplications.length === 0 ? (
          <div className="apm-state">
            <strong>No applications found</strong>
            <span>
              Try changing the search text or filters.
            </span>
          </div>
        ) : (
          <div className="apm-table-wrap">
            <table className="apm-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Student / Team Lead</th>
                  <th>Source</th>
                  <th>Mentor</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filteredApplications.map((application) => (
                  <tr key={getId(application)}>
                    <td>
                      <strong className="apm-project-name">
                        {getProjectTitle(application)}
                      </strong>

                      <small>
                        #{String(getId(application)).slice(-8)}
                      </small>
                    </td>

                    <td>
                      <strong>
                        {getName(application.studentId)}
                      </strong>

                      <small>
                        {getTeamMembers(application.teamId).length ||
                          "—"}{" "}
                        team members listed
                      </small>
                    </td>

                    <td>
                      {SOURCE_LABELS[application.source] ||
                        application.source ||
                        "—"}
                    </td>

                    <td>
                      {getName(application.mentorId)}
                    </td>

                    <td>
                      {formatDate(
                        application.submittedAt ||
                          application.createdAt
                      )}
                    </td>

                    <td>
                      <StatusPill status={application.status} />
                    </td>

                    <td>
                      <button
                        className="apm-view-button"
                        type="button"
                        onClick={() => openDetails(application)}
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div
          className="apm-modal-backdrop"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !decisionLoading
            ) {
              setSelected(null);
            }
          }}
        >
          <section
            className="apm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="apm-modal-title"
          >
            <div className="apm-modal-header">
              <div>
                <p className="apm-eyebrow">
                  APPLICATION DETAILS
                </p>

                <h2 id="apm-modal-title">
                  {getProjectTitle(selected)}
                </h2>

                <span className="apm-modal-id">
                  Application ID: {getId(selected)}
                </span>
              </div>

              <button
                className="apm-close"
                type="button"
                onClick={() => setSelected(null)}
                disabled={decisionLoading}
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            <div className="apm-modal-body">
              <div className="apm-detail-grid">
                <DetailRow label="Application source">
                  {SOURCE_LABELS[selected.source] ||
                    selected.source}
                </DetailRow>

                <DetailRow label="Current stage">
                  <StatusPill status={selected.status} />
                </DetailRow>

                <DetailRow label="Submitted on">
                  {formatDate(
                    selected.submittedAt || selected.createdAt
                  )}
                </DetailRow>

                <DetailRow label="Student / Team lead">
                  {getName(selected.studentId)}
                </DetailRow>

                <DetailRow label="Mentor">
                  {getName(selected.mentorId)}
                </DetailRow>

                <DetailRow label="Faculty proposer">
                  {getName(selected.facultyId, "—")}
                </DetailRow>

                <DetailRow label="Project domain">
                  {selectedProject.domain}
                </DetailRow>

                <DetailRow label="Technologies">
                  {(
                    selectedProject.technologies ||
                    selectedProject.technologyStack ||
                    []
                  ).join(", ")}
                </DetailRow>
              </div>

              <div className="apm-detail-section">
                <h3>Project description</h3>
                <p>
                  {selectedProject.description ||
                    "No project description provided."}
                </p>
              </div>

              {(selectedProject.specificFunctionalities || [])
                .length > 0 && (
                <div className="apm-detail-section">
                  <h3>Specific functionalities</h3>

                  <ul>
                    {selectedProject.specificFunctionalities.map(
                      (item, index) => (
                        <li key={index}>{item}</li>
                      )
                    )}
                  </ul>
                </div>
              )}

              {(selectedProject.sdgGoals || []).length > 0 && (
                <div className="apm-detail-section">
                  <h3>SDG goals</h3>

                  <div className="apm-tags">
                    {selectedProject.sdgGoals.map(
                      (goal, index) => (
                        <span key={index}>{goal}</span>
                      )
                    )}
                  </div>
                </div>
              )}

              <div className="apm-detail-section">
                <h3>Team members</h3>

                {selectedTeam.length ? (
                  <div className="apm-team-list">
                    {selectedTeam.map((member) => (
                      <div
                        className="apm-team-member"
                        key={getId(member)}
                      >
                        <div className="apm-avatar">
                          {getName(member, "?")
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div>
                          <strong>{getName(member)}</strong>
                          <span>
                            {member.email ||
                              "Email not available"}
                          </span>
                        </div>

                        {getId(selected.teamId?.leaderId) ===
                          getId(member) && (
                          <em>Team lead</em>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>Team details are not available.</p>
                )}
              </div>

              <div className="apm-detail-section">
                <h3>Approval history</h3>

                {(selected.approvalHistory || []).length ? (
                  <div className="apm-history">
                    {selected.approvalHistory.map(
                      (entry, index) => (
                        <div
                          className="apm-history-item"
                          key={`${entry.stage}-${index}`}
                        >
                          <span
                            className={`apm-history-dot ${
                              entry.action === "REJECTED"
                                ? "rejected"
                                : ""
                            }`}
                          />

                          <div>
                            <strong>
                              {STATUS_LABELS[entry.stage] ||
                                entry.stage}{" "}
                              · {entry.action}
                            </strong>

                            <span>
                              {formatDate(entry.actedAt)}
                            </span>

                            {entry.comment && (
                              <p>{entry.comment}</p>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <p>
                    No approval decisions have been recorded yet.
                  </p>
                )}
              </div>

              {selected.rejectionReason && (
                <div className="apm-alert apm-alert-error">
                  <strong>Rejection reason:</strong>{" "}
                  {selected.rejectionReason}
                </div>
              )}

              {isAdminStage ? (
                <div className="apm-decision-box">
                  <h3>
                    {selected.status === "ADMIN_REVIEW"
                      ? "Admin review"
                      : "Final admin review"}
                  </h3>

                  <p>
                    {selected.status === "ADMIN_REVIEW"
                      ? "Approving this stage sends the application to its assigned mentor."
                      : "Approving this stage finalizes the project allocation."}
                  </p>

                  <label htmlFor="apm-comment">
                    Comment (optional)
                  </label>

                  <textarea
                    id="apm-comment"
                    value={decisionComment}
                    onChange={(event) =>
                      setDecisionComment(event.target.value)
                    }
                    placeholder="Add a review comment..."
                    rows={3}
                  />

                  {decisionError && (
                    <div className="apm-alert apm-alert-error">
                      {decisionError}
                    </div>
                  )}

                  <div className="apm-decision-actions">
                    <button
                      type="button"
                      className="apm-reject"
                      onClick={() => submitDecision(false)}
                      disabled={decisionLoading}
                    >
                      {decisionLoading
                        ? "Submitting..."
                        : "Reject"}
                    </button>

                    <button
                      type="button"
                      className="apm-approve"
                      onClick={() => submitDecision(true)}
                      disabled={decisionLoading}
                    >
                      {decisionLoading
                        ? "Submitting..."
                        : "Approve"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="apm-waiting-note">
                  {selected.status === "APPROVED"
                    ? "This application has completed all approval stages."
                    : selected.status === "REJECTED"
                    ? "This application has been rejected."
                    : `This application is waiting for ${
                        selected.status === "MENTOR_REVIEW"
                          ? "the assigned mentor"
                          : "the faculty proposer"
                      } to review it. Admin actions will become available when it reaches an admin review stage.`}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminProjectManagement;
