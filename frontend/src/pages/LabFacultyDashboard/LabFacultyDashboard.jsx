import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchTeacherRoles,
  getMyLabSections,
} from "../../services/labFacultyService";
import "./LabFacultyDashboard.css";

function sectionQuery(section) {
  return new URLSearchParams({
    department: section.department,
    semester: String(section.semester),
    section: section.section,
  }).toString();
}

function LabFacultyDashboard() {
  const navigate = useNavigate();

  const [sections, setSections] = useState([]);
  const [labScope, setLabScope] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [sectionList, roles] = await Promise.all([
        getMyLabSections(),
        fetchTeacherRoles().catch(() => null),
      ]);

      setSections(sectionList);
      setLabScope(roles?.labScope || "");
    } catch (err) {
      setError(err?.message || "Unable to load your lab sections.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = sections.reduce(
    (sum, item) => ({
      students: sum.students + (item.studentCount || 0),
      teams: sum.teams + (item.teamCount || 0),
      approved: sum.approved + (item.approvedProjects || 0),
      pending: sum.pending + (item.pendingPPTReviews || 0),
    }),
    { students: 0, teams: 0, approved: 0, pending: 0 }
  );

  if (loading) {
    return (
      <section className="lab-dashboard">
        <div className="lab-state">Loading your lab dashboard...</div>
      </section>
    );
  }

  return (
    <section className="lab-dashboard">
      <div className="lab-header">
        <div>
          <span className="lab-label">LAB FACULTY</span>
          <h1>Lab Faculty Dashboard</h1>
          <p>
            Sections assigned to you, their teams and the project
            presentations waiting for your review.
          </p>
        </div>

        <button type="button" className="lab-btn lab-btn-light" onClick={loadData}>
          ↻ Refresh
        </button>
      </div>

      {error && (
        <div className="lab-alert lab-alert-error" role="alert">
          {error}
        </div>
      )}

      {labScope === "ALL" && (
        <div className="lab-alert lab-alert-info">
          The admin has not assigned sections to you yet, so every section is
          shown for now. Once sections are assigned, only those will appear
          here.
        </div>
      )}

      <div className="lab-summary">
        <div className="lab-summary-card">
          <span>Sections</span>
          <strong>{sections.length}</strong>
        </div>
        <div className="lab-summary-card">
          <span>Students</span>
          <strong>{totals.students}</strong>
        </div>
        <div className="lab-summary-card">
          <span>Teams</span>
          <strong>{totals.teams}</strong>
        </div>
        <div className="lab-summary-card lab-summary-highlight">
          <span>PPTs To Review</span>
          <strong>{totals.pending}</strong>
        </div>
      </div>

      {sections.length === 0 && !error ? (
        <div className="lab-state">
          No section has been assigned to you yet. Please contact the admin.
        </div>
      ) : (
        <div className="lab-section-grid">
          {sections.map((section) => (
            <div
              className="lab-section-card"
              key={`${section.department}-${section.semester}-${section.section}`}
            >
              <div className="lab-section-top">
                <div>
                  <h2>Section {section.section}</h2>
                  <p>
                    {section.department} · Semester {section.semester}
                  </p>
                </div>

                {section.pendingPPTReviews > 0 && (
                  <span className="lab-pill">
                    {section.pendingPPTReviews} to review
                  </span>
                )}
              </div>

              <div className="lab-section-stats">
                <div>
                  <strong>{section.studentCount}</strong>
                  <span>Students</span>
                </div>
                <div>
                  <strong>{section.teamCount}</strong>
                  <span>Teams</span>
                </div>
                <div>
                  <strong>{section.approvedProjects}</strong>
                  <span>Approved Projects</span>
                </div>
                <div>
                  <strong>{section.submittedPPTs}</strong>
                  <span>PPTs Submitted</span>
                </div>
              </div>

              <div className="lab-section-actions">
                <button
                  type="button"
                  className="lab-btn lab-btn-primary"
                  onClick={() =>
                    navigate(`/teacher/lab/students?${sectionQuery(section)}`)
                  }
                >
                  View Students
                </button>

                <button
                  type="button"
                  className="lab-btn lab-btn-light"
                  onClick={() => navigate("/teacher/lab/ppt-review")}
                >
                  Review PPTs
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default LabFacultyDashboard;
