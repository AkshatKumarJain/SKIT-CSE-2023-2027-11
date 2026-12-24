import { apiFetch } from "./api";

const LAB_ENDPOINT = "/api/lab-faculty/admin";

// GET /api/lab-faculty/admin/teachers
export async function getAdminLabTeachers() {
  const response = await apiFetch(`${LAB_ENDPOINT}/teachers`);

  return Array.isArray(response) ? response : [];
}

// PATCH /api/lab-faculty/admin/teachers/:teacherId/roles
export function updateAdminTeacherRoles(teacherId, roles) {
  return apiFetch(`${LAB_ENDPOINT}/teachers/${teacherId}/roles`, {
    method: "PATCH",
    body: JSON.stringify(roles),
  });
}

// GET /api/lab-faculty/admin/classes
// Every department + semester + section with its student count and lab faculty.
export async function getAdminLabClasses() {
  const response = await apiFetch(`${LAB_ENDPOINT}/classes`);

  return Array.isArray(response) ? response : [];
}

// POST /api/lab-faculty/admin/assignments
// classes: [{ department, semester, section }]
export function assignLabFaculty(teacherId, classes) {
  return apiFetch(`${LAB_ENDPOINT}/assignments`, {
    method: "POST",
    body: JSON.stringify({ teacherId, classes }),
  });
}

// DELETE /api/lab-faculty/admin/assignments/:assignmentId
export function removeLabFacultyAssignment(assignmentId) {
  return apiFetch(`${LAB_ENDPOINT}/assignments/${assignmentId}`, {
    method: "DELETE",
  });
}
