import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  fetchTeacherRoles,
  getCachedTeacherRoles,
} from "../../services/labFacultyService";
import "./Sidebar.css";

// Existing teacher links. For a teacher with both roles they sit under "Mentor".
const MENTOR_ITEMS = [
  { label: "Dashboard", path: "/teacher/dashboard", exact: true },
  { label: "Submit new Proposal", path: "/teacher/dashboard/project-proposals" },
  { label: "My Proposed Projects", path: "/teacher/dashboard/my-proposed-projects" },
  { label: "Mentoring Requests", path: "/teacher/dashboard/mentoring-requests" },
  { label: "Project Mentoring by Me", path: "/teacher/dashboard/my-mentoring-projects" },
  { label: "PPT Review", path: "/teacher/dashboard/ppt-review" },
  { label: "SRS Review", path: "/teacher/dashboard/srs-review" },
];

// Links for a teacher who is lab faculty of one or more sections.
const LAB_ITEMS = [
  { label: "Lab Dashboard", path: "/teacher/lab/dashboard" },
  { label: "Section Students", path: "/teacher/lab/students" },
  { label: "PPT Review", path: "/teacher/lab/ppt-review" },
  { label: "SRS Review", path: "/teacher/lab/srs-review" },
];

function Sidebar({ role }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Roles of a teacher (isMentor / isLabFaculty). Until they are loaded - or
  // if loading fails - the existing teacher menu is shown unchanged.
  const [teacherRoles, setTeacherRoles] = useState(() =>
    role === "teacher" ? getCachedTeacherRoles() : null
  );

  // Dropdowns the user opened/closed by hand: { mentor: true, lab: false }
  const [manualOpen, setManualOpen] = useState({});

  useEffect(() => {
    if (role !== "teacher") return undefined;

    let active = true;

    fetchTeacherRoles()
      .then((roles) => {
        if (active) setTeacherRoles(roles);
      })
      .catch(() => {
        // Keep the standard teacher menu when the roles cannot be loaded.
      });

    return () => {
      active = false;
    };
  }, [role]);

  const menuItems = {
    student: [
      "Dashboard",
      "Project Selection",
      "My Team",
      "SRS Submission",
      "PPT Submission",
    ],

    teacher: [
      "Dashboard",
      "Submit new Proposal",
      "My Proposed Projects",
      "Mentoring Requests",
      "Project Mentoring by Me",
      "PPT Review",
      "SRS Review",
    ],

    admin: [
      "Dashboard",
      "Project Allocation",
      "Project Bank",
      "SRS Submission",
      "PPT Submission",
      "Lab Faculty",
      "Profile",
    ],
  };

  const routes = {
    student: {
      Dashboard: "/student/dashboard",
      "Project Selection": "/project-selection",
      "My Team": "/project-selection/team",
      "SRS Submission": "/student/srs-submission",
      "PPT Submission": "/student/ppt-submission",
    },

    teacher: {
      Dashboard: "/teacher/dashboard",
      "Submit new Proposal": "/teacher/dashboard/project-proposals",
      "My Proposed Projects": "/teacher/dashboard/my-proposed-projects",
      "Mentoring Requests": "/teacher/dashboard/mentoring-requests",
      "Project Mentoring by Me": "/teacher/dashboard/my-mentoring-projects",
      "PPT Review": "/teacher/dashboard/ppt-review",
      "SRS Review": "/teacher/dashboard/srs-review",
    },

    admin: {
      Dashboard: "/admin/dashboard",
      "Project Allocation": "/admin/allocation-control",
      "Project Bank": "/admin/project-bank",
      "SRS Submission": "/admin/srs-submission",
      "PPT Submission": "/admin/ppt-submission",
      "Lab Faculty": "/admin/lab-faculty",
      Profile: "/profile",
    },
  };

  const items = menuItems[role] || [];

  const handleNavigation = (item) => {
    const path = routes[role]?.[item];

    if (path) {
      navigate(path);
    }
  };

  const isPathActive = (path, exact = false) => {
    if (exact) {
      return location.pathname === path;
    }

    return (
      location.pathname === path ||
      location.pathname.startsWith(`${path}/`)
    );
  };

  const isActive = (item) => {
    const path = routes[role]?.[item];

    if (!path) {
      return false;
    }

    return isPathActive(path, item === "Dashboard");
  };

  const isLabFaculty = role === "teacher" && teacherRoles?.isLabFaculty === true;
  const isDual = isLabFaculty && teacherRoles?.isMentor === true;

  const mentorActive = MENTOR_ITEMS.some((item) =>
    isPathActive(item.path, item.exact)
  );
  const labActive = LAB_ITEMS.some((item) => isPathActive(item.path));

  const isGroupOpen = (key, activeInGroup, defaultOpen) =>
    manualOpen[key] ?? (activeInGroup || defaultOpen);

  const toggleGroup = (key, currentlyOpen) => {
    setManualOpen((previous) => ({ ...previous, [key]: !currentlyOpen }));
  };

  const renderGroup = ({ key, title, groupItems, activeInGroup, defaultOpen }) => {
    const open = isGroupOpen(key, activeInGroup, defaultOpen);

    return (
      <div className="sidebar-group" key={key}>
        <button
          type="button"
          className={`sidebar-group-toggle ${activeInGroup ? "has-active" : ""}`}
          onClick={() => toggleGroup(key, open)}
          aria-expanded={open}
          aria-controls={`sidebar-group-${key}`}
        >
          <span>{title}</span>
          <span className={`sidebar-chevron ${open ? "open" : ""}`} aria-hidden="true">
            ▾
          </span>
        </button>

        {open && (
          <div className="sidebar-group-items" id={`sidebar-group-${key}`}>
            {groupItems.map((item) => (
              <button
                type="button"
                className={`sidebar-item sidebar-subitem ${
                  isPathActive(item.path, item.exact) ? "active" : ""
                }`}
                key={item.path}
                onClick={() => navigate(item.path)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderStandardItems = () =>
    items.map((item) => (
      <button
        type="button"
        className={`sidebar-item ${isActive(item) ? "active" : ""}`}
        key={item}
        onClick={() => handleNavigation(item)}
      >
        {item}
      </button>
    ));

  return (
    <aside className="sidebar">
      <div className="sidebar-content">
        <h2>
          {role?.charAt(0).toUpperCase() + role?.slice(1)}
        </h2>

        <nav className="sidebar-nav">
          {isDual ? (
            <>
              {renderGroup({
                key: "mentor",
                title: "Mentor",
                groupItems: MENTOR_ITEMS,
                activeInGroup: mentorActive,
                defaultOpen: !labActive,
              })}

              {renderGroup({
                key: "lab",
                title: "Lab Faculty",
                groupItems: LAB_ITEMS,
                activeInGroup: labActive,
                defaultOpen: false,
              })}
            </>
          ) : (
            <>
              {renderStandardItems()}

              {isLabFaculty &&
                renderGroup({
                  key: "lab",
                  title: "Lab Faculty",
                  groupItems: LAB_ITEMS,
                  activeInGroup: labActive,
                  defaultOpen: labActive,
                })}
            </>
          )}
        </nav>
      </div>
    </aside>
  );
}

export default Sidebar;
