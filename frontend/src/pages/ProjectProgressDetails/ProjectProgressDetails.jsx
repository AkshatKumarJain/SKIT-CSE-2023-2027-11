import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ProjectProgress from "../../components/ProjectProgress/ProjectProgress";
import { getProjectProgress } from "../../services/projectTrackingService";
import "./ProjectProgressDetails.css";

// Shortcuts that make sense for the person looking at the project right now.
function getShortcuts(progress) {
  const viewer = progress?.viewerRole;
  const srsStatus = progress?.stages?.srs?.status;
  const pptStatus = progress?.stages?.ppt?.status;
  const shortcuts = [];

  if (viewer === "TEAM") {
    shortcuts.push({ label: "Open SRS page", path: "/student/srs-submission" });
    shortcuts.push({ label: "Open PPT page", path: "/student/ppt-submission" });
  }

  if (viewer === "MENTOR" && srsStatus === "PENDING_MENTOR_REVIEW") {
    shortcuts.push({
      label: "Review the SRS",
      path: "/teacher/dashboard/srs-review",
      primary: true,
    });
  }

  if (viewer === "LAB_FACULTY") {
    if (srsStatus === "PENDING_LAB_REVIEW") {
      shortcuts.push({
        label: "Review the SRS",
        path: "/teacher/lab/srs-review",
        primary: true,
      });
    }

    if (pptStatus === "PENDING_COORDINATOR_REVIEW") {
      shortcuts.push({
        label: "Review the PPT",
        path: "/teacher/lab/ppt-review",
        primary: true,
      });
    }
  }

  return shortcuts;
}

function ProjectProgressDetails() {
  const navigate = useNavigate();
  const { applicationId } = useParams();

  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProgress = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      setProgress(await getProjectProgress(applicationId));
    } catch (err) {
      setProgress(null);
      setError(err?.message || "Unable to load this project.");
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const shortcuts = getShortcuts(progress);

  return (
    <section className="ppd-page">
      <div className="ppd-header">
        <div>
          <button
            type="button"
            className="ppd-back"
            onClick={() => navigate(-1)}
          >
            ← Back
          </button>

          <h1>Project Progress</h1>
          <p>
            Every update of this project: approval, SRS and PPT, with reviews
            and feedback.
          </p>
        </div>

        <button type="button" className="ppd-refresh" onClick={loadProgress}>
          ↻ Refresh
        </button>
      </div>

      {error && (
        <div className="ppd-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="ppd-state">Loading project...</div>
      ) : (
        progress && (
          <>
            {shortcuts.length > 0 && (
              <div className="ppd-shortcuts">
                {shortcuts.map((shortcut) => (
                  <button
                    type="button"
                    className={`ppd-shortcut ${
                      shortcut.primary ? "ppd-shortcut-primary" : ""
                    }`}
                    key={shortcut.path + shortcut.label}
                    onClick={() => navigate(shortcut.path)}
                  >
                    {shortcut.label}
                  </button>
                ))}
              </div>
            )}

            <ProjectProgress progress={progress} />
          </>
        )
      )}
    </section>
  );
}

export default ProjectProgressDetails;
