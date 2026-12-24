import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  getLabSectionStudents,
  getMyLabSections,
} from "../../services/labFacultyService";
import "./LabSectionStudents.css";

const PPT_STATUS_LABELS = {
  PENDING_MENTOR_REVIEW: "Pending Mentor Review",
  REVISION_REQUIRED: "Revision Required",
  PENDING_COORDINATOR_REVIEW: "Pending Your Review",
  REJECTED_BY_COORDINATOR: "Rejected",
  APPROVED: "Approved",
};

function formatStatus(status) {
  if (!status) return "—";

  return status
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function pptBadgeClass(status) {
  if (status === "APPROVED") return "lss-badge-green";
  if (status === "REVISION_REQUIRED" || status === "REJECTED_BY_COORDINATOR")
    return "lss-badge-red";
  if (status === "PENDING_COORDINATOR_REVIEW") return "lss-badge-orange";
  return "lss-badge-blue";
}

function sectionKey(item) {
  return `${item.department}|${item.semester}|${item.section}`;
}

function LabSectionStudents() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(true);

  const [result, setResult] = useState(null);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  // Load the sections assigned to the logged-in lab faculty.
  useEffect(() => {
    let active = true;

    getMyLabSections()
      .then((list) => {
        if (active) setSections(list);
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load your sections.");
      })
      .finally(() => {
        if (active) setSectionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // The selected section comes from the address bar, so links from the
  // dashboard open the right section directly.
  const selected = useMemo(() => {
    const department = searchParams.get("department");
    const semester = searchParams.get("semester");
    const section = searchParams.get("section");

    const fromUrl = sections.find(
      (item) =>
        item.department === department &&
        String(item.semester) === semester &&
        item.section === section
    );

    return fromUrl || sections[0] || null;
  }, [sections, searchParams]);

  const selectedKey = selected ? sectionKey(selected) : "";

  // Load the students whenever the selected section changes.
  useEffect(() => {
    if (!selected) return undefined;

    let active = true;

    setStudentsLoading(true);
    setError("");

    getLabSectionStudents(selected)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((err) => {
        if (active) {
          setResult(null);
          setError(err?.message || "Unable to load the students.");
        }
      })
      .finally(() => {
        if (active) setStudentsLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const handleSectionChange = (event) => {
    const next = sections.find((item) => sectionKey(item) === event.target.value);

    if (!next) return;

    setSearch("");
    setSearchParams({
      department: next.department,
      semester: String(next.semester),
      section: next.section,
    });
  };

  const students = useMemo(() => result?.students || [], [result]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return students;

    return students.filter((student) =>
      [
        student.name,
        student.email,
        student.rollNumber,
        student.project?.title,
        student.project?.mentorName,
        student.team?.leaderName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [students, search]);

  const withTeam = students.filter((student) => student.team).length;
  const withProject = students.filter((student) => student.project).length;
  const pendingReview = students.filter(
    (student) => student.ppt?.status === "PENDING_COORDINATOR_REVIEW"
  ).length;

  if (sectionsLoading) {
    return (
      <section className="lss-page">
        <div className="lss-state">Loading your sections...</div>
      </section>
    );
  }

  return (
    <section className="lss-page">
      <div className="lss-header">
        <div>
          <span className="lss-label">LAB FACULTY</span>
          <h1>Section Students</h1>
          <p>
            Students of your sections with their team, project and
            presentation status.
          </p>
        </div>

        {sections.length > 0 && (
          <label className="lss-select-wrap">
            <span>Section</span>
            <select
              className="lss-input"
              value={selectedKey}
              onChange={handleSectionChange}
            >
              {sections.map((item) => (
                <option value={sectionKey(item)} key={sectionKey(item)}>
                  {item.department} · Sem {item.semester} · Section {item.section}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error && (
        <div className="lss-alert" role="alert">
          {error}
        </div>
      )}

      {sections.length === 0 && !error ? (
        <div className="lss-state">
          No section has been assigned to you yet. Please contact the admin.
        </div>
      ) : (
        <>
          <div className="lss-summary">
            <div className="lss-summary-card">
              <span>Students</span>
              <strong>{result?.totalStudents ?? 0}</strong>
            </div>
            <div className="lss-summary-card">
              <span>In a Team</span>
              <strong>{withTeam}</strong>
            </div>
            <div className="lss-summary-card">
              <span>With a Project</span>
              <strong>{withProject}</strong>
            </div>
            <div className="lss-summary-card lss-summary-highlight">
              <span>PPTs To Review</span>
              <strong>{pendingReview}</strong>
            </div>
          </div>

          <div className="lss-card">
            <div className="lss-toolbar">
              <input
                type="search"
                className="lss-input"
                placeholder="Search by name, roll number, project or mentor"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              {pendingReview > 0 && (
                <button
                  type="button"
                  className="lss-btn"
                  onClick={() => navigate("/teacher/lab/ppt-review")}
                >
                  Review {pendingReview} PPT{pendingReview === 1 ? "" : "s"}
                </button>
              )}
            </div>

            {studentsLoading ? (
              <div className="lss-state">Loading students...</div>
            ) : filtered.length === 0 ? (
              <div className="lss-state">No students found.</div>
            ) : (
              <div className="lss-table-wrap">
                <table className="lss-table">
                  <thead>
                    <tr>
                      <th>Roll No.</th>
                      <th>Student</th>
                      <th>Team</th>
                      <th>Project</th>
                      <th>Mentor</th>
                      <th>PPT</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map((student) => (
                      <tr key={student.studentId}>
                        <td>{student.rollNumber}</td>
                        <td>
                          <strong>{student.name}</strong>
                          <span className="lss-sub">{student.email}</span>
                        </td>
                        <td>
                          {student.team ? (
                            <>
                              <span
                                className={`lss-badge ${
                                  student.team.role === "LEADER"
                                    ? "lss-badge-green"
                                    : "lss-badge-blue"
                                }`}
                              >
                                {student.team.role === "LEADER"
                                  ? "Leader"
                                  : "Member"}
                              </span>
                              <span className="lss-sub">
                                {student.team.role === "LEADER"
                                  ? `${student.team.size} members`
                                  : `Leader: ${student.team.leaderName}`}
                              </span>
                            </>
                          ) : (
                            <span className="lss-muted">No team</span>
                          )}
                        </td>
                        <td>
                          {student.project ? (
                            <>
                              <button
                                type="button"
                                className="lss-project-link"
                                onClick={() =>
                                  navigate(
                                    `/teacher/project/${student.project.applicationId}`
                                  )
                                }
                                title="View progress and updates"
                              >
                                {student.project.title}
                              </button>
                              <span className="lss-sub">
                                {formatStatus(student.project.status)}
                              </span>
                            </>
                          ) : (
                            <span className="lss-muted">Not selected</span>
                          )}
                        </td>
                        <td>{student.project?.mentorName || "—"}</td>
                        <td>
                          {student.ppt ? (
                            <span
                              className={`lss-badge ${pptBadgeClass(
                                student.ppt.status
                              )}`}
                            >
                              {PPT_STATUS_LABELS[student.ppt.status] ||
                                formatStatus(student.ppt.status)}
                            </span>
                          ) : (
                            <span className="lss-muted">Not submitted</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default LabSectionStudents;
