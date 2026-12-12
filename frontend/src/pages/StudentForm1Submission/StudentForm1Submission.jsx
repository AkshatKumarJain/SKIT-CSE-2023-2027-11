
import { useState } from "react";
import "./StudentForm1Submission.css";

// TEMPORARY MOCK DATA - Replace with backend data later.
const MOCK_FORM_CONFIG = {
  isSubmissionEnabled: true,
  deadline: null,
};

const MOCK_STUDENT_DATA = {
  isProjectAllocated: true,
  isTeamLeader: true,
  projectTitle: "Smart Campus Management System",
  teamId: "TEAM-001",
  leaderName: "Aditya Virmani",

  // Replace these mock members with the actual team members from the API.
  members: [
    {
      id: 1,
      name: "Aditya Virmani",
      mobileNo: "9876543210",
    },
    {
      id: 2,
      name: "Team Member 2",
      mobileNo: "9876543211",
    },
    {
      id: 3,
      name: "Team Member 3",
      mobileNo: "9876543212",
    },
    {
      id: 4,
      name: "Team Member 4",
      mobileNo: "9876543213",
    },
  ],
};

const createTechnologyRow = () => ({
  id: crypto.randomUUID(),
  technologyName: "",
  category: "",
  type: "",
  purpose: "",
});

const createSprintRow = () => ({
  id: crypto.randomUUID(),
  sprintName: "",
  userStory: "",
});

const createMemberRow = (member) => ({
  ...member,
  expertiseArea: "",
  projectRole: "",
});

function StudentForm1Submission() {
  const [technologies, setTechnologies] = useState([
    createTechnologyRow(),
  ]);

  const [sprints, setSprints] = useState([
    createSprintRow(),
  ]);

  const [members, setMembers] = useState(
    MOCK_STUDENT_DATA.members.map(createMemberRow)
  );

  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedAt, setSubmittedAt] = useState("");

  const isTeamLeader = MOCK_STUDENT_DATA.isTeamLeader;

  const canAccessForm =
    MOCK_FORM_CONFIG.isSubmissionEnabled &&
    MOCK_STUDENT_DATA.isProjectAllocated;

  if (!canAccessForm) return null;

  const isReadOnly = !isTeamLeader || isSubmitted;

  const handleTechnologyChange = (id, field, value) => {
    setTechnologies((previous) =>
      previous.map((row) =>
        row.id === id ? { ...row, [field]: value } : row
      )
    );
    setError("");
  };

  const handleSprintChange = (id, field, value) => {
    setSprints((previous) =>
      previous.map((row) =>
        row.id === id ? { ...row, [field]: value } : row
      )
    );
    setError("");
  };

  const handleMemberChange = (id, field, value) => {
    setMembers((previous) =>
      previous.map((member) =>
        member.id === id
          ? { ...member, [field]: value }
          : member
      )
    );
    setError("");
  };

  const addTechnologyRow = () => {
    setTechnologies((previous) => [
      ...previous,
      createTechnologyRow(),
    ]);
  };

  const removeTechnologyRow = (id) => {
    setTechnologies((previous) =>
      previous.filter((row) => row.id !== id)
    );
  };

  const addSprintRow = () => {
    setSprints((previous) => [
      ...previous,
      createSprintRow(),
    ]);
  };

  const removeSprintRow = (id) => {
    setSprints((previous) =>
      previous.filter((row) => row.id !== id)
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!isTeamLeader) {
      setError("Only the team leader can submit Form 1.");
      return;
    }

    const validTechnologies = technologies.every(
      (row) =>
        row.technologyName.trim() &&
        row.category &&
        row.type &&
        row.purpose.trim()
    );

    if (!technologies.length || !validTechnologies) {
      setError(
        "Please complete all Technology Stack fields before submitting."
      );
      return;
    }

    const validSprints = sprints.every(
      (row) =>
        row.sprintName.trim() &&
        row.userStory.trim()
    );

    if (!sprints.length || !validSprints) {
      setError(
        "Please complete the Sprint Name and Proposed User Story for every sprint."
      );
      return;
    }

    const validMembers = members.every(
      (member) =>
        member.expertiseArea.trim() &&
        member.projectRole.trim()
    );

    if (!members.length || !validMembers) {
      setError(
        "Please fill in the Expertise Area and Role in Project for every team member."
      );
      return;
    }

    setIsSubmitted(true);
    setSubmittedAt(new Date().toLocaleString());

    setSuccessMessage(
      "Form 1 has been submitted successfully in demo mode. The information is currently stored only in this browser."
    );
  };

  return (
    <section className="student-form1-page">
      {/* Page Header */}
      <div className="form1-page-header">
        <div>
          <h1>Form 1 Submission</h1>
          <p>
            Complete the project technology details, proposed sprints
            and team member information.
          </p>
        </div>

        <span
          className={`form1-status-badge ${
            isSubmitted ? "form1-submitted" : "form1-pending"
          }`}
        >
          {isSubmitted ? "Submitted" : "Not Submitted"}
        </span>
      </div>

      {/* Project Information */}
      <div className="form1-card">
        <div className="form1-card-heading">
          <div className="form1-heading-icon">01</div>
          <div>
            <h2>Project Information</h2>
            <p>Your allocated project and team details</p>
          </div>
        </div>

        <div className="form1-project-details">
          <div className="form1-detail-item">
            <span>Project Title</span>
            <strong>{MOCK_STUDENT_DATA.projectTitle}</strong>
          </div>

          <div className="form1-detail-item">
            <span>Team ID</span>
            <strong>{MOCK_STUDENT_DATA.teamId}</strong>
          </div>

          <div className="form1-detail-item">
            <span>Team Leader</span>
            <strong>{MOCK_STUDENT_DATA.leaderName}</strong>
          </div>
        </div>
      </div>

      {!isTeamLeader && (
        <div className="form1-member-notice">
          <span className="form1-info-icon">i</span>
          <div>
            <strong>View Only Access</strong>
            <p>
              Only your team leader can fill in and submit Form 1.
              You can view the information entered by your team leader.
            </p>
          </div>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmit}>
        {/* Technology Stack */}
        <div className="form1-card">
          <div className="form1-card-heading">
            <div className="form1-heading-icon">02</div>
            <div>
              <h2>Technology Stack</h2>
              <p>
                Mention the tools and technologies proposed for your project.
              </p>
            </div>
          </div>

          <div className="form1-table-wrapper">
            <table className="form1-table">
              <thead>
                <tr>
                  <th className="form1-sno-column">S.No.</th>
                  <th>Name of Tool / Technology</th>
                  <th>Frontend / Backend</th>
                  <th>Software / Hardware</th>
                  <th>Purpose of Use</th>
                  {isTeamLeader && !isSubmitted && (
                    <th className="form1-action-column">Action</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {technologies.map((row, index) => (
                  <tr key={row.id}>
                    <td className="form1-sno-cell">{index + 1}</td>

                    <td>
                      <input
                        type="text"
                        placeholder="e.g. React"
                        value={row.technologyName}
                        onChange={(event) =>
                          handleTechnologyChange(
                            row.id,
                            "technologyName",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        required
                      />
                    </td>

                    <td>
                      <select
                        value={row.category}
                        onChange={(event) =>
                          handleTechnologyChange(
                            row.id,
                            "category",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        required
                      >
                        <option value="">Select</option>
                        <option value="Frontend">Frontend</option>
                        <option value="Backend">Backend</option>
                        <option value="Both">Both</option>
                        <option value="Other">Other</option>
                      </select>
                    </td>

                    <td>
                      <select
                        value={row.type}
                        onChange={(event) =>
                          handleTechnologyChange(
                            row.id,
                            "type",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        required
                      >
                        <option value="">Select</option>
                        <option value="Software">Software</option>
                        <option value="Hardware">Hardware</option>
                      </select>
                    </td>

                    <td>
                      <textarea
                        placeholder="Explain its purpose"
                        value={row.purpose}
                        onChange={(event) =>
                          handleTechnologyChange(
                            row.id,
                            "purpose",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        rows={2}
                        required
                      />
                    </td>

                    {isTeamLeader && !isSubmitted && (
                      <td className="form1-action-cell">
                        <button
                          type="button"
                          className="form1-delete-row"
                          onClick={() => removeTechnologyRow(row.id)}
                          disabled={technologies.length === 1}
                          title="Remove row"
                        >
                          ×
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isTeamLeader && !isSubmitted && (
            <button
              type="button"
              className="form1-add-row-button"
              onClick={addTechnologyRow}
            >
              <span>+</span> Add Technology
            </button>
          )}
        </div>

        {/* Proposed Project Sprints */}
        <div className="form1-card">
          <div className="form1-card-heading">
            <div className="form1-heading-icon">03</div>
            <div>
              <h2>Proposed Project Sprints</h2>
              <p>
                Define the proposed development sprints and their user stories.
              </p>
            </div>
          </div>

          <div className="form1-table-wrapper">
            <table className="form1-table form1-sprint-table">
              <thead>
                <tr>
                  <th className="form1-sno-column">S.No.</th>
                  <th>Sprint Name</th>
                  <th>Proposed User Story for Each Sprint</th>
                  {isTeamLeader && !isSubmitted && (
                    <th className="form1-action-column">Action</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {sprints.map((row, index) => (
                  <tr key={row.id}>
                    <td className="form1-sno-cell">{index + 1}</td>

                    <td>
                      <input
                        type="text"
                        placeholder={`e.g. Sprint ${index + 1}`}
                        value={row.sprintName}
                        onChange={(event) =>
                          handleSprintChange(
                            row.id,
                            "sprintName",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        required
                      />
                    </td>

                    <td>
                      <textarea
                        placeholder="Describe the proposed user story and functionality"
                        value={row.userStory}
                        onChange={(event) =>
                          handleSprintChange(
                            row.id,
                            "userStory",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        rows={3}
                        required
                      />
                    </td>

                    {isTeamLeader && !isSubmitted && (
                      <td className="form1-action-cell">
                        <button
                          type="button"
                          className="form1-delete-row"
                          onClick={() => removeSprintRow(row.id)}
                          disabled={sprints.length === 1}
                          title="Remove sprint"
                        >
                          ×
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isTeamLeader && !isSubmitted && (
            <button
              type="button"
              className="form1-add-row-button"
              onClick={addSprintRow}
            >
              <span>+</span> Add Sprint
            </button>
          )}
        </div>

        {/* Team Member Details */}
        <div className="form1-card">
          <div className="form1-card-heading">
            <div className="form1-heading-icon">04</div>
            <div>
              <h2>Team Member Details</h2>
              <p>
                Member names and mobile numbers are prefilled.
                Complete the expertise and project role details.
              </p>
            </div>
          </div>

          <div className="form1-table-wrapper">
            <table className="form1-table form1-member-table">
              <thead>
                <tr>
                  <th className="form1-sno-column">S.No.</th>
                  <th>Student Name</th>
                  <th>Mobile Number</th>
                  <th>Expertise Area</th>
                  <th>Role in Project</th>
                </tr>
              </thead>

              <tbody>
                {members.map((member, index) => (
                  <tr key={member.id}>
                    <td className="form1-sno-cell">{index + 1}</td>

                    <td>
                      <div className="form1-prefilled-value">
                        {member.name}
                      </div>
                    </td>

                    <td>
                      <div className="form1-prefilled-value">
                        {member.mobileNo}
                      </div>
                    </td>

                    <td>
                      <input
                        type="text"
                        placeholder="e.g. Frontend Development"
                        value={member.expertiseArea}
                        onChange={(event) =>
                          handleMemberChange(
                            member.id,
                            "expertiseArea",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        required
                      />
                    </td>

                    <td>
                      <input
                        type="text"
                        placeholder="e.g. Frontend Developer"
                        value={member.projectRole}
                        onChange={(event) =>
                          handleMemberChange(
                            member.id,
                            "projectRole",
                            event.target.value
                          )
                        }
                        disabled={isReadOnly}
                        required
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="form1-info-message">
            <span className="form1-info-icon">i</span>
            <p>
              The team leader must complete the expertise area and
              role in the project for every team member.
            </p>
          </div>
        </div>

        {/* Submission */}
        <div className="form1-card form1-final-card">
          <div className="form1-final-heading">
            <div>
              <h2>Submit Form 1</h2>
              <p>
                Review all three tables before submitting your project details.
              </p>
            </div>
          </div>

          <div className="form1-deadline">
            <div className="form1-deadline-icon">◷</div>
            <div>
              <strong>Submission Deadline</strong>
              <span>
                {MOCK_FORM_CONFIG.deadline || "To be announced by admin"}
              </span>
            </div>
          </div>

          {isSubmitted ? (
            <div className="form1-submission-result">
              <div className="form1-result-header">
                <div className="form1-success-icon">✓</div>
                <div>
                  <h3>Form 1 Submitted</h3>
                  <p>
                    Your Form 1 information has been submitted in demo mode.
                  </p>
                </div>
              </div>

              <div className="form1-submission-date">
                <strong>Submission Date:</strong>
                <span>{submittedAt}</span>
              </div>

              <div className="form1-success-message">
                {successMessage}
              </div>
            </div>
          ) : isTeamLeader ? (
            <>
              {error && (
                <div className="form1-error-message">
                  {error}
                </div>
              )}

              <div className="form1-submit-actions">
                <button
                  type="submit"
                  className="form1-submit-button"
                >
                  Submit Form 1
                </button>
              </div>

              <p className="form1-demo-note">
                Demo mode: Form 1 details are currently stored only in
                React state. They will not be saved on the server.
              </p>
            </>
          ) : (
            <div className="form1-member-notice">
              <span className="form1-info-icon">i</span>
              <div>
                <strong>Waiting for Team Leader</strong>
                <p>
                  Only the team leader can submit Form 1. You can view
                  the details entered by your team leader.
                </p>
              </div>
            </div>
          )}
        </div>
      </form>
    </section>
  );
}

export default StudentForm1Submission;
