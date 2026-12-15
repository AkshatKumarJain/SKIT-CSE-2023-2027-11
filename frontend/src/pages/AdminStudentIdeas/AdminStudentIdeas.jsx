
import { useEffect, useMemo, useState } from "react";
import { getAllApplications } from "../../services/adminApplicationService";
import "./AdminStudentIdeas.css";

const getName = (value) => {
  if (!value) return "—";
  if (typeof value === "string") return value;
  return value.name || value.fullName || value.email || "—";
};

const getProject = (application) =>
  application.projectDetails || application.projectId || {};

const getTeamMembers = (team) => {
  if (!team) return [];
  const members = [
    ...(team.leaderId ? [team.leaderId] : []),
    ...(Array.isArray(team.memberIds) ? team.memberIds : []),
  ];

  return members.map(getName);
};

const formatDate = (date) => {
  if (!date) return "—";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

const statusLabel = (status) =>
  ({
    ADMIN_REVIEW: "Admin Review",
    MENTOR_REVIEW: "Mentor Review",
    FACULTY_REVIEW: "Faculty Review",
    ADMIN_FINAL_REVIEW: "Final Admin Review",
    APPROVED: "Approved",
    REJECTED: "Rejected",
  })[status] || status?.replaceAll("_", " ") || "Unknown";

function AdminStudentIdeas() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedIdea, setSelectedIdea] = useState(null);

  const loadIdeas = async () => {
    try {
      setLoading(true);
      setError("");
      const result = await getAllApplications();
      setApplications(
        (Array.isArray(result) ? result : []).filter(
          (item) => item.source === "OWN_IDEA"
        )
      );
    } catch (err) {
      setError(err.message || "Unable to load student ideas.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIdeas();
  }, []);

  const filteredIdeas = useMemo(() => {
    const query = search.trim().toLowerCase();

    return applications.filter((application) => {
      const project = getProject(application);
      const student = getName(application.studentId);
      const mentor = getName(application.mentorId);
      const team = getTeamMembers(application.teamId).join(" ");

      const matchesSearch =
        !query ||
        [
          project.title,
          project.domain,
          student,
          mentor,
          team,
          application.status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        statusFilter === "ALL" || application.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [applications, search, statusFilter]);

  const count = (status) =>
    applications.filter((item) => item.status === status).length;

  return (
    <div className="student-ideas-page">
      <div className="student-ideas-heading">
        <div>
          <span className="student-ideas-eyebrow">ADMINISTRATION</span>
          <h1>Student Ideas</h1>
          <p>View and monitor project ideas submitted by student teams.</p>
        </div>

        <button
          className="student-ideas-refresh"
          onClick={loadIdeas}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="student-ideas-stats">
        <div className="student-ideas-stat">
          <span>Total Ideas</span>
          <strong>{applications.length}</strong>
        </div>
        <div className="student-ideas-stat">
          <span>Under Review</span>
          <strong>
            {count("ADMIN_REVIEW") +
              count("MENTOR_REVIEW") +
              count("ADMIN_FINAL_REVIEW")}
          </strong>
        </div>
        <div className="student-ideas-stat">
          <span>Approved</span>
          <strong>{count("APPROVED")}</strong>
        </div>
        <div className="student-ideas-stat">
          <span>Rejected</span>
          <strong>{count("REJECTED")}</strong>
        </div>
      </div>

      <div className="student-ideas-toolbar">
        <input
          type="search"
          placeholder="Search by project, student, mentor or domain..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">All Statuses</option>
          <option value="ADMIN_REVIEW">Admin Review</option>
          <option value="MENTOR_REVIEW">Mentor Review</option>
          <option value="ADMIN_FINAL_REVIEW">Final Admin Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {error && (
        <div className="student-ideas-error">
          {error}
          <button onClick={loadIdeas}>Try again</button>
        </div>
      )}

      <div className="student-ideas-table-card">
        <div className="student-ideas-table-heading">
          <div>
            <h2>Submitted Ideas</h2>
            <p>{filteredIdeas.length} idea(s) found</p>
          </div>
        </div>

        {loading ? (
          <div className="student-ideas-empty">Loading student ideas...</div>
        ) : filteredIdeas.length === 0 ? (
          <div className="student-ideas-empty">
            No student ideas found.
          </div>
        ) : (
          <div className="student-ideas-table-wrap">
            <table className="student-ideas-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Student</th>
                  <th>Mentor</th>
                  <th>Team Size</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredIdeas.map((application) => {
                  const project = getProject(application);
                  const members = getTeamMembers(application.teamId);

                  return (
                    <tr key={application._id}>
                      <td>
                        <div className="student-ideas-project-title">
                          {project.title || "Untitled Project"}
                        </div>
                        <span className="student-ideas-muted">
                          {project.domain || "No domain"}
                        </span>
                      </td>
                      <td>{getName(application.studentId)}</td>
                      <td>{getName(application.mentorId)}</td>
                      <td>{members.length || "—"}</td>
                      <td>
                        {formatDate(
                          application.submittedAt || application.createdAt
                        )}
                      </td>
                      <td>
                        <span
                          className={`student-ideas-status status-${(
                            application.status || "unknown"
                          ).toLowerCase()}`}
                        >
                          {statusLabel(application.status)}
                        </span>
                      </td>
                      <td>
                        <button
                          className="student-ideas-view"
                          onClick={() => setSelectedIdea(application)}
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedIdea && (
        <div
          className="student-ideas-modal-overlay"
          onClick={() => setSelectedIdea(null)}
        >
          <div
            className="student-ideas-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="student-ideas-modal-header">
              <div>
                <span className="student-ideas-eyebrow">STUDENT SUBMISSION</span>
                <h2>{getProject(selectedIdea).title || "Project Details"}</h2>
              </div>
              <button
                className="student-ideas-close"
                onClick={() => setSelectedIdea(null)}
              >
                ×
              </button>
            </div>

            <div className="student-ideas-details">
              <div>
                <span>Domain</span>
                <strong>{getProject(selectedIdea).domain || "—"}</strong>
              </div>
              <div>
                <span>Student / Team Leader</span>
                <strong>{getName(selectedIdea.studentId)}</strong>
              </div>
              <div>
                <span>Mentor</span>
                <strong>{getName(selectedIdea.mentorId)}</strong>
              </div>
              <div>
                <span>Team Members</span>
                <strong>
                  {getTeamMembers(selectedIdea.teamId).join(", ") || "—"}
                </strong>
              </div>
              <div>
                <span>Submitted On</span>
                <strong>
                  {formatDate(
                    selectedIdea.submittedAt || selectedIdea.createdAt
                  )}
                </strong>
              </div>
              <div>
                <span>Current Status</span>
                <strong>{statusLabel(selectedIdea.status)}</strong>
              </div>
            </div>

            <div className="student-ideas-description">
              <span>Description</span>
              <p>{getProject(selectedIdea).description || "No description provided."}</p>
            </div>

            <div className="student-ideas-description">
              <span>Specific Functionalities</span>
              <p>
                {getProject(selectedIdea).specificFunctionalities?.join(", ") ||
                  "—"}
              </p>
            </div>

            <div className="student-ideas-description">
              <span>Technologies</span>
              <p>
                {(
                  getProject(selectedIdea).technologies ||
                  getProject(selectedIdea).technologyStack ||
                  []
                ).join(", ") || "—"}
              </p>
            </div>

            <div className="student-ideas-description">
              <span>SDG Goals</span>
              <p>{getProject(selectedIdea).sdgGoals?.join(", ") || "—"}</p>
            </div>

            {selectedIdea.rejectionReason && (
              <div className="student-ideas-description">
                <span>Rejection Reason</span>
                <p>{selectedIdea.rejectionReason}</p>
              </div>
            )}

            <div className="student-ideas-history">
              <h3>Approval History</h3>
              {selectedIdea.approvalHistory?.length ? (
                selectedIdea.approvalHistory.map((item, index) => (
                  <div className="student-ideas-history-item" key={index}>
                    <strong>{statusLabel(item.stage)}</strong>
                    <span>{item.action || "—"}</span>
                    <small>{formatDate(item.actedAt)}</small>
                    {item.comment && <p>{item.comment}</p>}
                  </div>
                ))
              ) : (
                <p>No approval history available yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminStudentIdeas;
