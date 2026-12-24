import "./ProjectProgress.css";

const COMPACT_EVENT_COUNT = 5;

function humanize(value) {
  if (!value) return "—";

  return value
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function stageTone(status) {
  if (status === "ACCEPTED" || status === "APPROVED") return "pp-tone-success";

  if (status === "REVISION_REQUIRED" || status === "REJECTED_BY_COORDINATOR")
    return "pp-tone-danger";

  if (!status || status === "NOT_SUBMITTED" || status === "LOCKED")
    return "pp-tone-muted";

  return "pp-tone-info";
}

function applicationNextStep(status) {
  if (status === "APPROVED") {
    return "The project is approved and allocated to your team.";
  }

  return `The project is in the approval process (${humanize(status)}).`;
}

function StageCard({ title, label, nextStep, status, version, updatedAt, deadline }) {
  return (
    <div className="pp-stage">
      <div className="pp-stage-top">
        <span className="pp-stage-title">{title}</span>
        <span className={`pp-badge ${stageTone(status)}`}>{label}</span>
      </div>

      <p className="pp-stage-next">{nextStep}</p>

      <div className="pp-stage-meta">
        {version ? <span>Version {version}</span> : null}
        {updatedAt ? <span>Updated {formatDateTime(updatedAt)}</span> : null}
        {!version && deadline ? <span>Deadline {formatDateTime(deadline)}</span> : null}
      </div>
    </div>
  );
}

/**
 * Where a project stands and everything that happened to it.
 *   progress: one item of /api/project-tracking/my, or /applications/:id
 *   compact:  dashboard version - shows the latest updates only
 *   onOpen:   when given, a "View full details" button is shown
 */
function ProjectProgress({ progress, compact = false, onOpen }) {
  if (!progress) return null;

  const { project, mentor, team, application, stages, timeline = [] } = progress;

  const events = compact ? timeline.slice(0, COMPACT_EVENT_COUNT) : timeline;
  const hiddenCount = timeline.length - events.length;

  return (
    <article className="pp-card">
      <div className="pp-header">
        <div className="pp-header-text">
          <span className="pp-domain">{project?.domain || "Project"}</span>
          <h2>{project?.title || "Untitled project"}</h2>

          <p className="pp-people">
            Mentor: <strong>{mentor?.name || "Not assigned"}</strong>
            {" · "}
            Team leader: <strong>{team?.leader?.name || "—"}</strong>
          </p>
        </div>

        <span className={`pp-badge ${stageTone(application?.status)}`}>
          {humanize(application?.status)}
        </span>
      </div>

      {!compact && (
        <div className="pp-about">
          {project?.description && <p>{project.description}</p>}

          <div className="pp-about-grid">
            <div>
              <span>Team Members</span>
              <strong>
                {team?.members?.length
                  ? team.members.map((member) => member.name).join(", ")
                  : "No other members"}
              </strong>
            </div>

            <div>
              <span>Technologies</span>
              <strong>
                {project?.technologies?.length
                  ? project.technologies.join(", ")
                  : "—"}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="pp-stages">
        <StageCard
          title="Project Approval"
          status={application?.status}
          label={humanize(application?.status)}
          nextStep={applicationNextStep(application?.status)}
          updatedAt={application?.approvedAt}
        />

        {stages?.srs ? (
          <StageCard
            title="SRS Document"
            status={stages.srs.status}
            label={stages.srs.label}
            nextStep={stages.srs.nextStep}
            version={stages.srs.latestVersionNumber}
            updatedAt={stages.srs.updatedAt}
            deadline={stages.srs.deadline}
          />
        ) : null}

        {stages?.ppt ? (
          <StageCard
            title="Project PPT"
            status={stages.ppt.status}
            label={stages.ppt.label}
            nextStep={stages.ppt.nextStep}
            version={stages.ppt.latestVersionNumber}
            updatedAt={stages.ppt.updatedAt}
          />
        ) : null}
      </div>

      {!stages?.srs && (
        <p className="pp-note">
          SRS and PPT submission open after the project is finally approved.
        </p>
      )}

      <div className="pp-updates">
        <h3>Project Updates</h3>

        {events.length === 0 ? (
          <p className="pp-empty">No updates yet.</p>
        ) : (
          <ol className="pp-timeline">
            {events.map((event) => (
              <li className={`pp-event pp-event-${event.tone}`} key={event.id}>
                <span className="pp-event-dot" aria-hidden="true" />

                <div className="pp-event-body">
                  <div className="pp-event-top">
                    <strong>{event.title}</strong>
                    <span className="pp-event-module">{event.module}</span>
                  </div>

                  {event.detail && <p className="pp-event-detail">{event.detail}</p>}

                  <span className="pp-event-meta">
                    {event.actor ? `${event.actor} · ` : ""}
                    {formatDateTime(event.at)}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}

        {compact && onOpen && (
          <button type="button" className="pp-open-button" onClick={onOpen}>
            {hiddenCount > 0
              ? `View all ${timeline.length} updates`
              : "View full details"}
          </button>
        )}
      </div>
    </article>
  );
}

export default ProjectProgress;
