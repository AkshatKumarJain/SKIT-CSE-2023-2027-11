
import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";
import "./AdminDashboard.css";

function AdminDashboard() {
  const [projects, setProjects] = useState([]);
  const [applications, setApplications] = useState([]);
  const [students, setStudents] = useState([]);
  const [phases, setPhases] = useState([]);
  const [studentError, setStudentError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const getArray = (data, key) => {
      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.[key])) return data[key];
      return [];
    };

    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        setError("");

        const [projectData, applicationData, phaseData] =
          await Promise.all([
            apiFetch("/api/projects"),
            apiFetch("/api/project-applications/admin"),
            apiFetch("/api/project-selection/").catch(() => []),
          ]);

        setProjects(getArray(projectData, "projects"));
        setApplications(getArray(applicationData, "applications"));
        setPhases(getArray(phaseData, "phases"));

        try {
          const studentData = await apiFetch("/api/admin/students");
          setStudents(getArray(studentData, "students"));
          setStudentError(false);
        } catch {
          setStudentError(true);
        }
      } catch (err) {
        setError(err.message || "Unable to load dashboard data.");
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const allocated = projects.filter(
    (project) => project.visibilityStatus === "ALLOCATED"
  ).length;

  const reserved = projects.filter(
    (project) => project.visibilityStatus === "RESERVED"
  ).length;

  const available = projects.filter(
    (project) => project.visibilityStatus === "AVAILABLE"
  ).length;

  const pending = applications.filter(
    (application) =>
      !["APPROVED", "REJECTED"].includes(application.status)
  ).length;

  const approved = applications.filter(
    (application) => application.status === "APPROVED"
  ).length;

  const rejected = applications.filter(
    (application) => application.status === "REJECTED"
  ).length;

  const ownIdeas = projects.filter(
    (project) => project.source === "OWN_IDEA"
  ).length;

  const facultyProjects = projects.filter(
    (project) => project.source === "FACULTY_PROJECT"
  ).length;

  const projectBank = projects.filter(
    (project) => project.source === "PROJECT_BANK"
  ).length;

  const totalProjects = projects.length;

  const getPercent = (value, total) =>
    total ? Math.round((value / total) * 100) : 0;

  const getName = (value) => {
    if (!value) return "—";
    if (typeof value === "string") return value;

    return value.name || value.title || value.email || "—";
  };

  // Uses the actual populated projectId field
  const getProjectName = (application) => {
    return getName(application.projectId);
  };

  // Uses the actual application source field
  const getSourceLabel = (application) => {
    const source = application.source || application.projectId?.source;

    const labels = {
      OWN_IDEA: "Student Idea",
      FACULTY_PROJECT: "Faculty Project",
      PROJECT_BANK: "Project Bank",
    };

    return labels[source] || "—";
  };

  const getStatusLabel = (status) => {
    const labels = {
      ADMIN_REVIEW: "Pending (Admin)",
      MENTOR_REVIEW: "Pending (Mentor)",
      FACULTY_REVIEW: "Pending (Faculty)",
      ADMIN_FINAL_REVIEW: "Final Review",
      APPROVED: "Approved",
      REJECTED: "Rejected",
    };

    return labels[status] || status || "—";
  };

  const getStatusClass = (status) =>
    String(status || "").toLowerCase().replace(/_/g, "-");

  const formatDate = (date) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "—";

    return parsedDate.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const phaseLabels = {
    OWN_IDEA: "Student Idea Projects",
    FACULTY_PROJECT: "Faculty Projects",
    PROJECT_BANK: "Project Bank",
  };

  const phaseDescriptions = {
    OWN_IDEA: "Students can submit their own project ideas",
    FACULTY_PROJECT: "Choose from faculty proposed projects",
    PROJECT_BANK: "Choose from the available project bank",
  };

  // Sort using the actual submittedAt field
  const sortedApplications = [...applications].sort(
    (a, b) =>
      new Date(b.submittedAt || b.createdAt || 0).getTime() -
      new Date(a.submittedAt || a.createdAt || 0).getTime()
  );

  const distributionStyle = `conic-gradient(
    #7045e8 0% ${getPercent(ownIdeas, totalProjects)}%,
    #16a36a ${getPercent(ownIdeas, totalProjects)}% ${getPercent(
      ownIdeas + facultyProjects,
      totalProjects
    )}%,
    #2563eb ${getPercent(
      ownIdeas + facultyProjects,
      totalProjects
    )}% 100%
  )`;

  if (loading) {
    return (
      <section className="admin-dashboard">
        <div className="dashboard-loading">Loading dashboard...</div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="admin-dashboard">
        <div className="dashboard-error">{error}</div>
      </section>
    );
  }

  return (
    <section className="admin-dashboard">
      <div className="dashboard-heading">
        <div>
          <h1>Welcome Back, Admin</h1>
          <p>
            Here's an overview of student activities and project allocation.
          </p>
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="dashboard-stat">
          <div className="stat-icon stat-purple">♙</div>
          <div>
            <span>Total Students</span>
            <strong>{studentError ? "—" : students.length}</strong>
          </div>
        </div>

        <div className="dashboard-stat">
          <div className="stat-icon stat-green">♧</div>
          <div>
            <span>Total Mentors</span>
            <strong>—</strong>
            <small>Mentor API required</small>
          </div>
        </div>

        <div className="dashboard-stat">
          <div className="stat-icon stat-blue">▣</div>
          <div>
            <span>Total Projects</span>
            <strong>{totalProjects}</strong>
          </div>
        </div>

        <div className="dashboard-stat">
          <div className="stat-icon stat-red">◷</div>
          <div>
            <span>Pending Applications</span>
            <strong className="stat-red-text">{pending}</strong>
          </div>
        </div>

        <div className="dashboard-stat">
          <div className="stat-icon stat-green">✓</div>
          <div>
            <span>Active Projects</span>
            <strong className="stat-green-text">{allocated}</strong>
          </div>
        </div>
      </div>

      <div className="dashboard-main-grid">
        <div className="dashboard-panel distribution-panel">
          <div className="panel-heading">
            <div>
              <h2>Project Type Distribution</h2>
              <p>Projects grouped by their source</p>
            </div>
          </div>

          <div className="distribution-content">
            <div className="distribution-chart">
              <div
                className="distribution-donut"
                style={{ background: distributionStyle }}
              >
                <div className="donut-center">
                  <strong>{totalProjects}</strong>
                  <span>Total Projects</span>
                </div>
              </div>
            </div>

            <div className="distribution-legend">
              <div className="legend-row">
                <span className="legend-dot purple-dot"></span>
                <span>Student Idea Projects</span>
                <strong>{ownIdeas}</strong>
                <small>{getPercent(ownIdeas, totalProjects)}%</small>
              </div>

              <div className="legend-row">
                <span className="legend-dot green-dot"></span>
                <span>Faculty Projects</span>
                <strong>{facultyProjects}</strong>
                <small>{getPercent(facultyProjects, totalProjects)}%</small>
              </div>

              <div className="legend-row">
                <span className="legend-dot blue-dot"></span>
                <span>Project Bank</span>
                <strong>{projectBank}</strong>
                <small>{getPercent(projectBank, totalProjects)}%</small>
              </div>
            </div>
          </div>
        </div>

        <div className="dashboard-panel phases-panel">
          <div className="panel-heading">
            <div>
              <h2>Project Allocation Phases</h2>
              <p>Selection phase availability</p>
            </div>
          </div>

          {phases.length > 0 ? (
            <div className="phase-list">
              {phases.map((phase, index) => {
                const label =
                  phaseLabels[phase.phase] || phase.phase || "Project Phase";

                return (
                  <div className="phase-item" key={phase._id || phase.phase}>
                    <div className={`phase-number phase-number-${index % 3}`}>
                      {index + 1}
                    </div>

                    <div className="phase-details">
                      <strong>{label}</strong>
                      <span>
                        {phaseDescriptions[phase.phase] ||
                          "Project selection phase"}
                      </span>
                      <small>
                        {phase.startDate
                          ? `Starts ${formatDate(phase.startDate)}`
                          : "Schedule not set"}
                      </small>
                    </div>

                    <span
                      className={`phase-status ${
                        phase.isActive ? "phase-open" : "phase-closed"
                      }`}
                    >
                      {phase.isActive ? "OPEN" : "CLOSED"}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="phase-empty">
              No project allocation phases found.
            </div>
          )}

          <div className="phase-closed-row">
            <span className="phase-lock">▣</span>
            <div>
              <strong>Allocation Status</strong>
              <small>
                {phases.filter((phase) => phase.isActive).length} of{" "}
                {phases.length} phases currently active
              </small>
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-panel recent-panel">
        <div className="panel-heading recent-heading">
          <div>
            <h2>Recent Applications</h2>
            <p>Latest project applications submitted by students</p>
          </div>

          <span className="recent-count">
            {applications.length} Applications
          </span>
        </div>

        {sortedApplications.length > 0 ? (
          <div className="dashboard-table-wrapper">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>APPLICANT</th>
                  <th>PROJECT TITLE</th>
                  <th>TYPE</th>
                  <th>MENTOR</th>
                  <th>STATUS</th>
                  <th>APPLIED ON</th>
                </tr>
              </thead>

              <tbody>
                {sortedApplications.slice(0, 8).map((application) => (
                  <tr key={application._id}>
                    <td>
                      <strong>{getName(application.studentId)}</strong>
                      <small>
                        {application.studentId?.rollNumber ||
                          application.studentId?.email ||
                          ""}
                      </small>
                    </td>

                    <td>{getProjectName(application)}</td>

                    <td>
                      <span
                        className={`project-type ${
                          getSourceLabel(application)
                            .toLowerCase()
                            .replace(/\s/g, "-")
                        }`}
                      >
                        {getSourceLabel(application)}
                      </span>
                    </td>

                    <td>{getName(application.mentorId)}</td>

                    <td>
                      <span
                        className={`dashboard-status ${getStatusClass(
                          application.status
                        )}`}
                      >
                        {getStatusLabel(application.status)}
                      </span>
                    </td>

                    <td>
                      {formatDate(
                        application.submittedAt || application.createdAt
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-empty">
            No applications have been submitted yet.
          </div>
        )}
      </div>

      <div className="dashboard-bottom-stats">
        <div>
          <span>Approved Applications</span>
          <strong>{approved}</strong>
        </div>

        <div>
          <span>Rejected Applications</span>
          <strong>{rejected}</strong>
        </div>

        <div>
          <span>Reserved Projects</span>
          <strong>{reserved}</strong>
        </div>

        <div>
          <span>Available Projects</span>
          <strong>{available}</strong>
        </div>
      </div>
    </section>
  );
}

export default AdminDashboard;
