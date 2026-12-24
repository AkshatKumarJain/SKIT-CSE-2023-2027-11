import { useCallback, useEffect, useMemo, useState } from "react";
import {
  assignLabFaculty,
  getAdminLabClasses,
  getAdminLabTeachers,
  removeLabFacultyAssignment,
  updateAdminTeacherRoles,
} from "../../services/adminLabFacultyService";
import "./AdminLabFaculty.css";

const TABS = [
  { key: "teachers", label: "Teachers & Roles" },
  { key: "sections", label: "Sections" },
];

function classKey(item) {
  return `${item.department}|${item.semester}|${item.section}`;
}

function classLabel(item) {
  return `${item.department} · Sem ${item.semester} · Sec ${item.section}`;
}

/* A section chip with an inline "are you sure" before removing it. */
function AssignmentChip({ assignmentId, label, busy, onRemove }) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <span className="alf-chip alf-chip-confirm">
        Remove {label}?
        <button
          type="button"
          className="alf-chip-yes"
          onClick={() => {
            setConfirming(false);
            onRemove(assignmentId);
          }}
          disabled={busy}
        >
          Yes
        </button>
        <button
          type="button"
          className="alf-chip-no"
          onClick={() => setConfirming(false)}
        >
          No
        </button>
      </span>
    );
  }

  return (
    <span className="alf-chip">
      {label}
      <button
        type="button"
        className="alf-chip-x"
        onClick={() => setConfirming(true)}
        disabled={busy}
        aria-label={`Remove ${label}`}
      >
        ×
      </button>
    </span>
  );
}

/* ---------------- Teachers & roles ---------------- */

function TeacherCard({ teacher, classes, busy, onToggleRole, onAssign, onRemove }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState([]);

  const assignedKeys = new Set(teacher.sections.map(classKey));
  const available = classes.filter(
    (item) => item.studentCount > 0 && !assignedKeys.has(classKey(item))
  );

  const toggleClass = (key) => {
    setSelected((previous) =>
      previous.includes(key)
        ? previous.filter((item) => item !== key)
        : [...previous, key]
    );
  };

  const handleAssign = async () => {
    const chosen = available
      .filter((item) => selected.includes(classKey(item)))
      .map(({ department, semester, section }) => ({ department, semester, section }));

    if (chosen.length === 0) return;

    const ok = await onAssign(teacher.teacherId, chosen);

    if (ok) {
      setSelected([]);
      setOpen(false);
    }
  };

  return (
    <div className="alf-card">
      <div className="alf-teacher-top">
        <div className="alf-teacher-info">
          <h3>{teacher.name}</h3>
          <p>
            {teacher.designation}
            {teacher.department ? ` · ${teacher.department}` : ""}
          </p>
          <span>{teacher.email}</span>
        </div>

        <div className="alf-roles">
          <label className="alf-toggle">
            <input
              type="checkbox"
              checked={teacher.isMentor}
              onChange={(event) =>
                onToggleRole(teacher.teacherId, { isMentor: event.target.checked })
              }
              disabled={busy}
            />
            Mentor
          </label>

          <label className="alf-toggle">
            <input
              type="checkbox"
              checked={teacher.isLabFaculty}
              onChange={(event) =>
                onToggleRole(teacher.teacherId, { isLabFaculty: event.target.checked })
              }
              disabled={busy}
            />
            Lab Faculty
          </label>
        </div>
      </div>

      <div className="alf-sections-row">
        <span className="alf-sections-title">Assigned sections</span>

        {teacher.sections.length === 0 ? (
          <span className="alf-muted">None</span>
        ) : (
          <div className="alf-chips">
            {teacher.sections.map((item) => (
              <AssignmentChip
                key={item.assignmentId}
                assignmentId={item.assignmentId}
                label={classLabel(item)}
                busy={busy}
                onRemove={onRemove}
              />
            ))}
          </div>
        )}
      </div>

      <div className="alf-actions">
        <button
          type="button"
          className="alf-btn alf-btn-light"
          onClick={() => setOpen((value) => !value)}
          disabled={busy}
        >
          {open ? "Close" : "Assign sections"}
        </button>
      </div>

      {open && (
        <div className="alf-assign-panel">
          {available.length === 0 ? (
            <p className="alf-muted">
              This teacher is already assigned to every section that has
              students.
            </p>
          ) : (
            <>
              <p className="alf-hint">
                Select the sections this teacher will handle as lab faculty.
                The Lab Faculty role is enabled automatically.
              </p>

              <div className="alf-check-grid">
                {available.map((item) => (
                  <label className="alf-check" key={classKey(item)}>
                    <input
                      type="checkbox"
                      checked={selected.includes(classKey(item))}
                      onChange={() => toggleClass(classKey(item))}
                    />
                    <span>
                      {classLabel(item)}
                      <small>{item.studentCount} students</small>
                    </span>
                  </label>
                ))}
              </div>

              <div className="alf-actions">
                <button
                  type="button"
                  className="alf-btn alf-btn-primary"
                  onClick={handleAssign}
                  disabled={busy || selected.length === 0}
                >
                  {busy
                    ? "Assigning..."
                    : `Assign ${selected.length || ""} section${
                        selected.length === 1 ? "" : "s"
                      }`}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Sections ---------------- */

function ClassCard({ item, teachers, busy, onAssign, onRemove }) {
  const [teacherId, setTeacherId] = useState("");

  const assignedIds = new Set(item.labFaculty.map((member) => String(member.teacherId)));
  const candidates = teachers.filter(
    (teacher) => !assignedIds.has(String(teacher.teacherId))
  );

  const handleAdd = async () => {
    if (!teacherId) return;

    const ok = await onAssign(teacherId, [
      { department: item.department, semester: item.semester, section: item.section },
    ]);

    if (ok) setTeacherId("");
  };

  return (
    <div className="alf-card">
      <div className="alf-class-top">
        <div>
          <h3>Section {item.section}</h3>
          <p>
            {item.department} · Semester {item.semester}
          </p>
        </div>

        <span className="alf-count">{item.studentCount} students</span>
      </div>

      <div className="alf-sections-row">
        <span className="alf-sections-title">Lab faculty</span>

        {item.labFaculty.length === 0 ? (
          <span className="alf-warn">Not assigned</span>
        ) : (
          <div className="alf-chips">
            {item.labFaculty.map((member) => (
              <AssignmentChip
                key={member.assignmentId}
                assignmentId={member.assignmentId}
                label={member.name}
                busy={busy}
                onRemove={onRemove}
              />
            ))}
          </div>
        )}
      </div>

      <div className="alf-add-row">
        <select
          className="alf-input"
          value={teacherId}
          onChange={(event) => setTeacherId(event.target.value)}
          disabled={busy}
          aria-label={`Add lab faculty to ${classLabel(item)}`}
        >
          <option value="">Add a lab faculty...</option>
          {candidates.map((teacher) => (
            <option value={teacher.teacherId} key={teacher.teacherId}>
              {teacher.name}
              {teacher.isLabFaculty ? "" : " (will become lab faculty)"}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="alf-btn alf-btn-primary"
          onClick={handleAdd}
          disabled={busy || !teacherId}
        >
          Add
        </button>
      </div>
    </div>
  );
}

/* ---------------- Page ---------------- */

function AdminLabFaculty() {
  const [activeTab, setActiveTab] = useState("teachers");

  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    const [teacherList, classList] = await Promise.all([
      getAdminLabTeachers(),
      getAdminLabClasses(),
    ]);

    setTeachers(teacherList);
    setClasses(classList);
  }, []);

  useEffect(() => {
    loadData()
      .catch((err) => setError(err?.message || "Unable to load lab faculty data."))
      .finally(() => setLoading(false));
  }, [loadData]);

  // Runs a change, reloads the lists and reports the outcome. Returns true on success.
  const runAction = useCallback(
    async (action, successMessage) => {
      try {
        setBusy(true);
        setError("");
        setSuccess("");

        const result = await action();

        await loadData();
        setSuccess(
          typeof successMessage === "function" ? successMessage(result) : successMessage
        );

        return true;
      } catch (err) {
        setError(err?.message || "Something went wrong. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [loadData]
  );

  const handleToggleRole = (teacherId, roles) =>
    runAction(() => updateAdminTeacherRoles(teacherId, roles), "Teacher roles updated.");

  const handleAssign = (teacherId, classList) =>
    runAction(
      () => assignLabFaculty(teacherId, classList),
      (result) =>
        result?.added > 0
          ? `Lab faculty assigned to ${result.added} section${result.added === 1 ? "" : "s"}.`
          : "The teacher was already assigned to the selected section."
    );

  const handleRemove = (assignmentId) =>
    runAction(() => removeLabFacultyAssignment(assignmentId), "Assignment removed.");

  const filteredTeachers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return teachers;

    return teachers.filter((teacher) =>
      [teacher.name, teacher.email, teacher.department, teacher.designation]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [teachers, search]);

  const uncovered = classes.filter(
    (item) => item.studentCount > 0 && item.labFaculty.length === 0
  ).length;

  if (loading) {
    return (
      <section className="alf-page">
        <div className="alf-state">Loading lab faculty data...</div>
      </section>
    );
  }

  return (
    <section className="alf-page">
      <div className="alf-header">
        <div>
          <h1>Lab Faculty</h1>
          <p>
            Give teachers the Mentor and Lab Faculty roles and assign lab
            faculty to each section. A teacher can hold both roles, a section
            can have several lab faculty, and a lab faculty can handle several
            sections.
          </p>
          <p className="alf-note">
            Only teacher accounts are listed here. If an admin also works as a
            mentor or lab faculty, they use their separate teacher login for
            that - the admin login is only for admin work.
          </p>
        </div>
      </div>

      {error && (
        <div className="alf-alert alf-alert-error" role="alert">
          {error}
        </div>
      )}

      {success && <div className="alf-alert alf-alert-success">{success}</div>}

      {uncovered > 0 && (
        <div className="alf-alert alf-alert-info">
          {uncovered} section{uncovered === 1 ? " has" : "s have"} no lab
          faculty assigned yet.
        </div>
      )}

      <div className="alf-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`alf-tab ${activeTab === tab.key ? "active" : ""}`}
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "teachers" && (
        <>
          <input
            type="search"
            className="alf-input alf-search"
            placeholder="Search teachers by name, email or department"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {filteredTeachers.length === 0 ? (
            <div className="alf-state">No teachers found.</div>
          ) : (
            filteredTeachers.map((teacher) => (
              <TeacherCard
                key={teacher.teacherId}
                teacher={teacher}
                classes={classes}
                busy={busy}
                onToggleRole={handleToggleRole}
                onAssign={handleAssign}
                onRemove={handleRemove}
              />
            ))
          )}
        </>
      )}

      {activeTab === "sections" &&
        (classes.length === 0 ? (
          <div className="alf-state">
            No sections found. Sections appear once students have registered.
          </div>
        ) : (
          <div className="alf-grid">
            {classes.map((item) => (
              <ClassCard
                key={classKey(item)}
                item={item}
                teachers={teachers}
                busy={busy}
                onAssign={handleAssign}
                onRemove={handleRemove}
              />
            ))}
          </div>
        ))}
    </section>
  );
}

export default AdminLabFaculty;
