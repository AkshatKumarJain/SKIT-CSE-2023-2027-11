
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../services/api";
import "./AdminFacultyProjects.css";

const getName = (value) => {
  if (!value) return "—";
  if (typeof value === "string") return value;
  return value.name || value.fullName || value.email || "—";
};

const getDepartment = (project) =>
  project.facultyId?.department ||
  project.createdBy?.department ||
  "—";

const getFaculty = (project) =>
  project.facultyId || project.createdBy || null;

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
    AVAILABLE: "Available",
    RESERVED: "Reserved",
    ALLOCATED: "Allocated",
    HIDDEN: "Hidden",
  })[status] || status?.replaceAll("_", " ") || "Unknown";

function AdminFacultyProjects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedProject, setSelectedProject] = useState(null);

  const loadProjects = async () => {
    try {
      setLoading(true);
      setError("");

      const result = await apiFetch("/api/projects");
      const list = Array.isArray(result)
        ? result
        : Array.isArray(result?.data)
          ? result.data
          : [];

      setProjects(
        list.filter((project) => project.source === "FACULTY_PROJECT")
      );
    } catch (err) {
      setError(err.message || "Unable to load faculty projects.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const filteredProjects = useMemo(() => {
    const query = search.trim().toLowerCase();

    return projects.filter((project) => {
      const faculty = getFaculty(project);

      const matchesSearch =
        !query ||
        [
          project.title,
          project.domain,
          project.description,
          faculty?.name,
          faculty?.email,
          faculty?.department,
          project.visibilityStatus,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        statusFilter === "ALL" ||
        project.visibilityStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projects, search, statusFilter]);

  const count = (status) =>
    projects.filter((project) => project.visibilityStatus === status).length;

  return (
    <div className="faculty-projects-page">
      <div className="faculty-projects-heading">
        <div>
          <span className="faculty-projects-eyebrow">ADMINISTRATION</span>
          <h1>Faculty Projects</h1>
          <p>View and monitor projects proposed by faculty members.</p>
        </div>

        <button
          className="faculty-projects-refresh"
          onClick={loadProjects}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="faculty-projects-stats">
        <div className="faculty-projects-stat">
          <span>Total Faculty Projects</span>
          <strong>{projects.length}</strong>
        </div>
        <div className="faculty-projects-stat">
          <span>Available</span>
          <strong>{count("AVAILABLE")}</strong>
        </div>
        <div className="faculty-projects-stat">
          <span>Reserved</span>
          <strong>{count("RESERVED")}</strong>
        </div>
        <div className="faculty-projects-stat">
          <span>Allocated</span>
          <strong>{count("ALLOCATED")}</strong>
        </div>
      </div>

      <div className="faculty-projects-toolbar">
        <input
          type="search"
          placeholder="Search by project, faculty or domain..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">All Statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="RESERVED">Reserved</option>
          <option value="ALLOCATED">Allocated</option>
          <option value="HIDDEN">Hidden</option>
        </select>
      </div>

      {error && (
        <div className="faculty-projects-error">
          {error}
          <button onClick={loadProjects}>Try again</button>
        </div>
      )}

      <div className="faculty-projects-table-card">
        <div className="faculty-projects-table-heading">
          <div>
            <h2>Faculty Proposed Projects</h2>
            <p>{filteredProjects.length} project(s) found</p>
          </div>
        </div>

        {loading ? (
          <div className="faculty-projects-empty">Loading faculty projects...</div>
        ) : filteredProjects.length === 0 ? (
          <div className="faculty-projects-empty">
            No faculty projects found.
          </div>
        ) : (
          <div className="faculty-projects-table-wrap">
            <table className="faculty-projects-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Faculty</th>
                  <th>Department</th>
                  <th>Max Team Size</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((project) => {
                  const faculty = getFaculty(project);

                  return (
                    <tr key={project._id}>
                      <td>
                        <div className="faculty-projects-project-title">
                          {project.title || "Untitled Project"}
                        </div>
                        <span className="faculty-projects-muted">
                          {project.domain || "No domain"}
                        </span>
                      </td>
                      <td>{getName(faculty)}</td>
                      <td>{getDepartment(project)}</td>
                      <td>{project.maxTeamSize ?? "—"}</td>
                      <td>{formatDate(project.createdAt)}</td>
                      <td>
                        <span
                          className={`faculty-projects-status status-${(
                            project.visibilityStatus || "unknown"
                          ).toLowerCase()}`}
                        >
                          {statusLabel(project.visibilityStatus)}
                        </span>
                      </td>
                      <td>
                        <button
                          className="faculty-projects-view"
                          onClick={() => setSelectedProject(project)}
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

      {selectedProject && (
        <div
          className="faculty-projects-modal-overlay"
          onClick={() => setSelectedProject(null)}
        >
          <div
            className="faculty-projects-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="faculty-projects-modal-header">
              <div>
                <span className="faculty-projects-eyebrow">
                  FACULTY PROPOSAL
                </span>
                <h2>{selectedProject.title || "Project Details"}</h2>
              </div>
              <button
                className="faculty-projects-close"
                onClick={() => setSelectedProject(null)}
              >
                ×
              </button>
            </div>

            <div className="faculty-projects-details">
              <div>
                <span>Faculty Name</span>
                <strong>{getName(getFaculty(selectedProject))}</strong>
              </div>
              <div>
                <span>Faculty Email</span>
                <strong>{getFaculty(selectedProject)?.email || "—"}</strong>
              </div>
              <div>
                <span>Phone Number</span>
                <strong>{getFaculty(selectedProject)?.phoneNo || "—"}</strong>
              </div>
              <div>
                <span>Department</span>
                <strong>{getDepartment(selectedProject)}</strong>
              </div>
              <div>
                <span>Domain</span>
                <strong>{selectedProject.domain || "—"}</strong>
              </div>
              <div>
                <span>Maximum Team Size</span>
                <strong>{selectedProject.maxTeamSize ?? "—"}</strong>
              </div>
              <div>
                <span>Created On</span>
                <strong>{formatDate(selectedProject.createdAt)}</strong>
              </div>
              <div>
                <span>Visibility Status</span>
                <strong>{statusLabel(selectedProject.visibilityStatus)}</strong>
              </div>
            </div>

            <div className="faculty-projects-description">
              <span>Description</span>
              <p>{selectedProject.description || "No description provided."}</p>
            </div>

            <div className="faculty-projects-description">
              <span>Specific Functionalities</span>
              <p>
                {selectedProject.specificFunctionalities?.join(", ") || "—"}
              </p>
            </div>

            <div className="faculty-projects-description">
              <span>Technologies</span>
              <p>{selectedProject.technologies?.join(", ") || "—"}</p>
            </div>

            <div className="faculty-projects-description">
              <span>SDG Goals</span>
              <p>{selectedProject.sdgGoals?.join(", ") || "—"}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminFacultyProjects;
