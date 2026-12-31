import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useState, useEffect, useCallback } from "react";
import { getUserRole } from "./services/auth";
import { getMyProfile } from "./services/profileService";

import Navbar from "./components/Navbar/Navbar";
import DashboardLayout from "./components/DashboardLayout/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";

import Login from "./pages/Login/Login";
import AdminRegistration from "./pages/Login/AdminRegistration";
import ForgotPassword from "./pages/ForgotPassword/ForgotPassword";
import ResetPassword from "./pages/ResetPassword/ResetPassword";
import Profile from "./pages/Profile/Profile";

import StudentDashboard from "./pages/StudentDashboard/StudentDashboard";
import StudentPPTSubmission from "./pages/StudentPPTSubmission/StudentPPTSubmission";
import LabFacultyDashboard from "./pages/LabFacultyDashboard/LabFacultyDashboard";
import LabSectionStudents from "./pages/LabSectionStudents/LabSectionStudents";
import LabPPTReview from "./pages/LabPPTReview/LabPPTReview";
import StudentSRSSubmission from "./pages/StudentSRSSubmission/StudentSRSSubmission";
import SRSReview from "./pages/SRSReview/SRSReview";
import MentorPPTReview from "./pages/MentorPPTReview/MentorPPTReview";
import ProjectProgressDetails from "./pages/ProjectProgressDetails/ProjectProgressDetails";
import TeacherDashboard from "./pages/TeacherDashboard/TeacherDashboard";
import TeacherProjectProposal from "./pages/TeacherProjectProposal/TeacherProjectProposal";
import TeacherProposedProjects from "./pages/TeacherProposedProjects/TeacherProposedProjects";
import TeacherMentoringProjects from "./pages/TeacherMentoringProjects/TeacherMentoringProjects";
import TeacherMentoringRequests from "./pages/TeacherMentoringRequests/TeacherMentoringRequests";
import AdminDashboard from "./pages/AdminDashboard/AdminDashboard";
import AdminPPTSubmission from "./pages/AdminPPTSubmission/AdminPPTSubmission";
import AdminLabFaculty from "./pages/AdminLabFaculty/AdminLabFaculty";
import AdminSRSSubmission from "./pages/AdminSRSSubmission/AdminSRSSubmission";

// Admin Project Management
import AdminProjectManagement from "./pages/AdminProjectManagement/AdminProjectManagement";

// Admin Student Ideas and Faculty Projects
import AdminStudentIdeas from "./pages/AdminStudentIdeas/AdminStudentIdeas";
import AdminFacultyProjects from "./pages/AdminFacultyProjects/AdminFacultyProjects";

// Project Selection
import ProjectSelection from "./pages/Projectselection/Projectselection";
import StudentIdea from "./pages/Studentidea/Studentidea";
import FacultyIdea from "./pages/Facultyidea/Facultyidea";
import ProjectBank from "./pages/Projectbank/Projectbank";
import TeamSelection from "./pages/TeamSelection/TeamSelection";

// Admin Project Bank Pages
import AdminProjectBank from "./pages/Adminprojectbank/Adminprojectbank";
import AdminAddProject from "./pages/Adminaddproject/Adminaddproject";
import AdminUploadProjects from "./pages/Adminuploadprojects/Adminuploadprojects";
import AdminAllocationControl from "./pages/Adminallocationcontrol/Adminallocationcontrol";

import "./pages/Projectselection/Projectselection.css";

function AppContent() {
  const location = useLocation();
  const role = getUserRole();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const data = await (role ? getMyProfile() : Promise.resolve(null));
        if (active) setProfile(data);
      } catch (error) {
        if (active) {
          console.error("Failed to load profile:", error);
          setProfile(null);
        }
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [location, role]);

  const handleProfileUpdate = useCallback((updatedProfile) => {
    setProfile(updatedProfile);
  }, []);

  const isLoggedIn = !!role;

  return (
    <>
      <Navbar
        isLoggedIn={isLoggedIn}
        name={profile?.name || ""}
        profileImage={profile?.profilePhotoUrl || ""}
      />

      <Routes>
        {/* Authentication */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin/register" element={<AdminRegistration />} />

        <Route
          path="/forgot-password"
          element={<ForgotPassword />}
        />

        <Route
          path="/reset-password/:token"
          element={<ResetPassword />}
        />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile onProfileUpdate={handleProfileUpdate} />
            </ProtectedRoute>
          }
        />

        {/* Student Project Selection */}
        <Route
          path="/project-selection"
          element={
            <ProtectedRoute allowedRole="student">
              <DashboardLayout role="student" />
            </ProtectedRoute>
          }
        >
          <Route index element={<ProjectSelection />} />

          <Route
            path="student-idea"
            element={<StudentIdea />}
          />

          <Route
            path="faculty"
            element={<FacultyIdea />}
          />

          <Route
            path="bank"
            element={<ProjectBank />}
          />

          <Route
            path="team"
            element={<TeamSelection />}
          />
        </Route>

        {/* Student Dashboard */}
        <Route
          path="/student/dashboard"
          element={
            <ProtectedRoute allowedRole="student">
              <DashboardLayout role="student" />
            </ProtectedRoute>
          }
        >
          <Route index element={<StudentDashboard />} />
        </Route>

        {/* Student SRS Submission and project progress */}
        <Route
          path="/student/srs-submission"
          element={
            <ProtectedRoute allowedRole="student">
              <DashboardLayout role="student" />
            </ProtectedRoute>
          }
        >
          <Route index element={<StudentSRSSubmission />} />
        </Route>

        <Route
          path="/student/project/:applicationId"
          element={
            <ProtectedRoute allowedRole="student">
              <DashboardLayout role="student" />
            </ProtectedRoute>
          }
        >
          <Route index element={<ProjectProgressDetails />} />
        </Route>

        {/* Student PPT Submission */}
        <Route
          path="/student/ppt-submission"
          element={
            <ProtectedRoute allowedRole="student">
              <DashboardLayout role="student" />
            </ProtectedRoute>
          }
        >
          <Route index element={<StudentPPTSubmission />} />
        </Route>

        {/* Teacher Dashboard */}
        <Route
          path="/teacher/dashboard"
          element={
            <ProtectedRoute allowedRole="teacher">
              <DashboardLayout role="teacher" />
            </ProtectedRoute>
          }
        >
          <Route index element={<TeacherDashboard />} />

          <Route
            path="project-proposals"
            element={<TeacherProjectProposal />}
          />

          <Route
            path="my-proposed-projects"
            element={<TeacherProposedProjects />}
          />

          <Route
            path="my-mentoring-projects"
            element={<TeacherMentoringProjects />}
          />

          <Route path="ppt-review" element={<MentorPPTReview />} />
          <Route path="srs-review" element={<SRSReview stage="mentor" />} />

          <Route
            path="mentoring-requests"
            element={<TeacherMentoringRequests />}
          />
        </Route>

        {/* Teacher - open one project (mentor / lab faculty) */}
        <Route
          path="/teacher/project/:applicationId"
          element={
            <ProtectedRoute allowedRole="teacher">
              <DashboardLayout role="teacher" />
            </ProtectedRoute>
          }
        >
          <Route index element={<ProjectProgressDetails />} />
        </Route>

        {/* Teacher - Lab Faculty section */}
        <Route
          path="/teacher/lab"
          element={
            <ProtectedRoute allowedRole="teacher">
              <DashboardLayout role="teacher" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<LabFacultyDashboard />} />
          <Route path="students" element={<LabSectionStudents />} />
          <Route path="ppt-review" element={<LabPPTReview />} />
          <Route path="srs-review" element={<SRSReview stage="lab" />} />
        </Route>

        {/* Admin Project Bank */}
        <Route
          path="/admin/project-bank"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminProjectBank />} />

          <Route
            path="add"
            element={<AdminAddProject />}
          />

          <Route
            path="upload"
            element={<AdminUploadProjects />}
          />
        </Route>

        {/* Admin Allocation Control */}
        <Route
          path="/admin/allocation-control"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminAllocationControl />} />
        </Route>

        {/* Admin Project Management */}
        <Route
          path="/admin/projects"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminProjectManagement />} />
        </Route>

        {/* Admin Student Ideas */}
        <Route
          path="/admin/student-ideas"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminStudentIdeas />} />
        </Route>

        {/* Admin Faculty Projects */}
        <Route
          path="/admin/faculty-projects"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminFacultyProjects />} />
        </Route>

        {/* Admin SRS Submission and project progress */}
        <Route
          path="/admin/srs-submission"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminSRSSubmission />} />
        </Route>

        <Route
          path="/admin/project/:applicationId"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<ProjectProgressDetails />} />
        </Route>

        {/* Admin Lab Faculty */}
        <Route
          path="/admin/lab-faculty"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminLabFaculty />} />
        </Route>

        {/* Admin PPT Submission */}
        <Route
          path="/admin/ppt-submission"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminPPTSubmission />} />
        </Route>

        {/* Admin Dashboard */}
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRole="admin">
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
        </Route>
      </Routes>
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
