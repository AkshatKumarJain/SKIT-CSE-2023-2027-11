import mongoose from "mongoose";
import Teacher from "../teachers/teacher.model";
import Student from "../students/student.model";
import User from "../users/user.model";
import teamModel from "../teams/team.model";
import projectApplicationModel from "../projectApplications/projectApplication.model";
import projectPPTModel from "../projectPPTs/projectPPT.model";
import { ACTIVE_APPLICATION_STATUSES } from "../projectApplications/projectApplication.type";
import { requireSection } from "../students/student.section";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import LabFacultyAssignment from "./labFaculty.model";
import {
    classKey,
    getLabFacultyScope,
    getStudentUserIdsForClasses,
} from "./labFaculty.scope";
import type { ClassScope, LabSemester } from "./labFaculty.type";

type ClassSummary = ClassScope & { studentCount: number };

const fail = (message: string, status: number, code: string): never => {
    throw new AppError(message, status, code);
};

const toSemester = (value: unknown): LabSemester => {
    const semester = Number(value);
    if (semester !== 7 && semester !== 8)
        return fail("Semester must be 7 or 8.", 400, ERROR_CODES.VALIDATION_ERROR);
    return semester;
};

const toDepartment = (value: unknown): string => {
    if (typeof value !== "string" || !value.trim())
        return fail("Department is required.", 400, ERROR_CODES.VALIDATION_ERROR);
    return value.trim();
};

const toObjectId = (value: unknown, label: string): mongoose.Types.ObjectId => {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value))
        return fail(`A valid ${label} is required.`, 400, ERROR_CODES.VALIDATION_ERROR);
    return new mongoose.Types.ObjectId(value);
};

const parseClass = (input: any): ClassScope => ({
    department: toDepartment(input?.department),
    semester: toSemester(input?.semester),
    section: requireSection(input?.section),
});

const byClass = (a: ClassScope, b: ClassScope) =>
    a.department.localeCompare(b.department) ||
    a.semester - b.semester ||
    a.section.localeCompare(b.section);

class LabFacultyService {
    // ------------------------------------------------------------------
    // Shared helpers
    // ------------------------------------------------------------------

    /** Every class (department + semester + section) that has at least one student. */
    private async classIndex(): Promise<Map<string, ClassSummary>> {
        const students = await Student.find().select("userId semester section").lean();
        const users = await User.find({ _id: { $in: students.map((student) => student.userId) } })
            .select("department")
            .lean();
        const departments = new Map(users.map((user) => [String(user._id), (user.department ?? "").trim()]));

        const index = new Map<string, ClassSummary>();
        for (const student of students) {
            const department = departments.get(String(student.userId));
            if (!department || !student.section) continue;

            const scope: ClassScope = {
                department,
                semester: student.semester as LabSemester,
                section: student.section,
            };
            const key = classKey(scope);
            const existing = index.get(key);
            if (existing) existing.studentCount += 1;
            else index.set(key, { ...scope, studentCount: 1 });
        }
        return index;
    }

    private async requireTeacherProfile(teacherUserId: mongoose.Types.ObjectId | string) {
        const teacher = await Teacher.findOne({ userId: teacherUserId });
        if (!teacher) return fail("Teacher not found.", 404, ERROR_CODES.TEACHER_NOT_FOUND);

        // Mentor / Lab Faculty roles belong to teacher accounts only. An admin account
        // can never hold them - a person who is both uses a separate teacher account.
        const account = await User.findById(teacher.userId).select("role").lean();
        if (account?.role !== "teacher")
            return fail("Only teacher accounts can be mentors or lab faculty.", 400, ERROR_CODES.VALIDATION_ERROR);
        return teacher;
    }

    // ------------------------------------------------------------------
    // Admin: teachers and their roles
    // ------------------------------------------------------------------

    async listTeachers() {
        const teachers = await Teacher.find().lean();
        const users = await User.find({ _id: { $in: teachers.map((teacher) => teacher.userId) } })
            .select("name email phoneNo department profilePhotoUrl role")
            .lean();
        const userMap = new Map(
            users.filter((user) => user.role === "teacher").map((user) => [String(user._id), user])
        );

        const assignments = await LabFacultyAssignment.find().lean();
        const byTeacher = new Map<string, typeof assignments>();
        for (const assignment of assignments) {
            const key = String(assignment.teacherId);
            byTeacher.set(key, [...(byTeacher.get(key) ?? []), assignment]);
        }

        return teachers
            .filter((teacher) => userMap.has(String(teacher.userId)))
            .map((teacher) => {
                const user = userMap.get(String(teacher.userId));
                const sections = (byTeacher.get(String(teacher.userId)) ?? [])
                    .map((assignment) => ({
                        assignmentId: assignment._id,
                        department: assignment.department,
                        semester: assignment.semester as LabSemester,
                        section: assignment.section,
                    }))
                    .sort(byClass);

                return {
                    teacherId: teacher.userId,
                    name: user?.name ?? "Unknown",
                    email: user?.email ?? "",
                    phoneNo: user?.phoneNo ?? "",
                    department: user?.department ?? "",
                    designation: teacher.designation,
                    isMentor: teacher.isMentor,
                    isLabFaculty: teacher.isLabFaculty,
                    sections,
                };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    async updateTeacherRoles(
        teacherUserId: string,
        input: { isMentor?: unknown; isLabFaculty?: unknown }
    ) {
        const teacherId = toObjectId(teacherUserId, "teacher id");

        const hasMentor = input?.isMentor !== undefined;
        const hasLab = input?.isLabFaculty !== undefined;
        if (!hasMentor && !hasLab)
            return fail("Provide isMentor and/or isLabFaculty.", 400, ERROR_CODES.VALIDATION_ERROR);
        if (hasMentor && typeof input.isMentor !== "boolean")
            return fail("isMentor must be true or false.", 400, ERROR_CODES.VALIDATION_ERROR);
        if (hasLab && typeof input.isLabFaculty !== "boolean")
            return fail("isLabFaculty must be true or false.", 400, ERROR_CODES.VALIDATION_ERROR);

        const teacher = await this.requireTeacherProfile(teacherId);

        if (hasLab && input.isLabFaculty === false) {
            const assigned = await LabFacultyAssignment.countDocuments({ teacherId });
            if (assigned > 0)
                return fail(
                    "Remove this teacher's section assignments before removing the Lab Faculty role.",
                    409,
                    ERROR_CODES.VALIDATION_ERROR
                );
        }

        if (hasMentor) teacher.isMentor = input.isMentor as boolean;
        if (hasLab) teacher.isLabFaculty = input.isLabFaculty as boolean;
        await teacher.save();

        return {
            teacherId: teacher.userId,
            isMentor: teacher.isMentor,
            isLabFaculty: teacher.isLabFaculty,
        };
    }

    // ------------------------------------------------------------------
    // Admin: classes and assignments
    // ------------------------------------------------------------------

    /** All classes with their student count and assigned lab faculty. */
    async listClasses() {
        const index = await this.classIndex();

        const assignments = await LabFacultyAssignment.find().lean();
        const users = await User.find({ _id: { $in: assignments.map((item) => item.teacherId) } })
            .select("name email")
            .lean();
        const userMap = new Map(users.map((user) => [String(user._id), user]));

        const classes = new Map<string, ClassSummary & { labFaculty: any[] }>();
        for (const [key, summary] of index) classes.set(key, { ...summary, labFaculty: [] });

        for (const assignment of assignments) {
            const scope: ClassScope = {
                department: assignment.department,
                semester: assignment.semester as LabSemester,
                section: assignment.section,
            };
            const key = classKey(scope);
            const entry = classes.get(key) ?? { ...scope, studentCount: 0, labFaculty: [] };
            const user = userMap.get(String(assignment.teacherId));
            entry.labFaculty.push({
                assignmentId: assignment._id,
                teacherId: assignment.teacherId,
                name: user?.name ?? "Unknown",
                email: user?.email ?? "",
            });
            classes.set(key, entry);
        }

        return [...classes.values()].sort(byClass);
    }

    async listAssignments(filter: { teacherId?: unknown; department?: unknown; semester?: unknown; section?: unknown }) {
        const query: Record<string, unknown> = {};
        if (filter.teacherId !== undefined && filter.teacherId !== "")
            query.teacherId = toObjectId(filter.teacherId, "teacher id");
        if (filter.department !== undefined && filter.department !== "")
            query.department = toDepartment(filter.department);
        if (filter.semester !== undefined && filter.semester !== "")
            query.semester = toSemester(filter.semester);
        if (filter.section !== undefined && filter.section !== "")
            query.section = requireSection(filter.section);

        return LabFacultyAssignment.find(query)
            .populate("teacherId", "name email department")
            .sort({ department: 1, semester: 1, section: 1 })
            .lean();
    }

    /**
     * Assign one teacher to one or more classes. Safe to repeat: classes the teacher
     * already has are skipped. The teacher is automatically given the Lab Faculty role.
     */
    async assignTeacher(adminId: string, input: { teacherId?: unknown; classes?: unknown }) {
        const teacherId = toObjectId(input?.teacherId, "teacher id");
        if (!Array.isArray(input?.classes) || input.classes.length === 0)
            return fail("Select at least one class to assign.", 400, ERROR_CODES.VALIDATION_ERROR);
        if (input.classes.length > 50)
            return fail("You can assign at most 50 classes at a time.", 400, ERROR_CODES.VALIDATION_ERROR);

        const teacher = await this.requireTeacherProfile(teacherId);
        const index = await this.classIndex();
        const assignedBy = toObjectId(adminId, "admin id");

        // Validate everything first so a bad class does not leave a partial result.
        const resolved = new Map<string, ClassScope>();
        for (const raw of input.classes) {
            const parsed = parseClass(raw);
            const known = index.get(classKey(parsed));
            if (!known)
                return fail(
                    `No students found in ${parsed.department} · Semester ${parsed.semester} · Section ${parsed.section}.`,
                    400,
                    ERROR_CODES.VALIDATION_ERROR
                );
            // Store the department exactly as it is spelled on the student accounts.
            resolved.set(classKey(known), {
                department: known.department,
                semester: known.semester,
                section: known.section,
            });
        }

        let created = 0;
        for (const scope of resolved.values()) {
            const result = await LabFacultyAssignment.updateOne(
                { teacherId, ...scope },
                { $setOnInsert: { teacherId, ...scope, assignedBy } },
                { upsert: true }
            );
            if (result.upsertedCount > 0) created += 1;
        }

        if (!teacher.isLabFaculty) {
            teacher.isLabFaculty = true;
            await teacher.save();
        }

        return {
            teacherId,
            added: created,
            alreadyAssigned: resolved.size - created,
            isLabFaculty: true,
        };
    }

    async removeAssignment(assignmentId: string) {
        const id = toObjectId(assignmentId, "assignment id");
        const assignment = await LabFacultyAssignment.findByIdAndDelete(id);
        if (!assignment) return fail("Assignment not found.", 404, ERROR_CODES.NOT_FOUND);

        // A teacher with no class left is no longer lab faculty of anything.
        const remaining = await LabFacultyAssignment.countDocuments({ teacherId: assignment.teacherId });
        if (remaining === 0) {
            await Teacher.updateOne({ userId: assignment.teacherId }, { $set: { isLabFaculty: false } });
        }

        return { assignmentId: id, teacherId: assignment.teacherId, remainingAssignments: remaining };
    }

    // ------------------------------------------------------------------
    // Teacher: own roles, sections and students
    // ------------------------------------------------------------------

    /** Used by the frontend to decide which sidebar sections to show. */
    async getMyRoles(userId: string) {
        const teacher = await this.requireTeacherProfile(userId);
        const scope = await getLabFacultyScope(userId);

        return {
            isMentor: teacher.isMentor,
            isLabFaculty: teacher.isLabFaculty,
            // ASSIGNED: limited to the classes below, ALL: legacy access to every class
            labScope: !scope.isLabFaculty ? "NONE" : scope.restricted ? "ASSIGNED" : "ALL",
            sections: scope.classes,
        };
    }

    private async requireLabScope(userId: string) {
        const scope = await getLabFacultyScope(userId);
        if (!scope.isLabFaculty)
            return fail("Only lab faculty can access this resource.", 403, ERROR_CODES.FORBIDDEN);
        return scope;
    }

    private async scopedClasses(userId: string): Promise<ClassSummary[]> {
        const scope = await this.requireLabScope(userId);
        const index = await this.classIndex();
        if (!scope.restricted) return [...index.values()].sort(byClass);

        return scope.classes
            .map((item) => index.get(classKey(item)) ?? { ...item, studentCount: 0 })
            .sort(byClass);
    }

    /** Dashboard cards: every class of the lab faculty with live counts. */
    async getMySections(userId: string) {
        const classes = await this.scopedClasses(userId);

        const result = [];
        for (const item of classes) {
            const studentIds = await getStudentUserIdsForClasses([item]);

            const teams = await teamModel
                .find({ leaderId: { $in: studentIds }, status: { $ne: "CANCELLED" } })
                .select("_id")
                .lean();
            const teamIds = teams.map((team) => team._id);

            const [approvedProjects, pendingPPTReviews, submittedPPTs] = await Promise.all([
                projectApplicationModel.countDocuments({ teamId: { $in: teamIds }, status: "APPROVED" }),
                projectPPTModel.countDocuments({
                    studentId: { $in: studentIds },
                    status: "PENDING_COORDINATOR_REVIEW",
                }),
                projectPPTModel.countDocuments({ studentId: { $in: studentIds } }),
            ]);

            result.push({
                ...item,
                teamCount: teams.length,
                approvedProjects,
                submittedPPTs,
                pendingPPTReviews,
            });
        }
        return result;
    }

    /** Students of one class with team, project and PPT status. */
    async getSectionStudents(userId: string, query: { department?: unknown; semester?: unknown; section?: unknown }) {
        const target = parseClass(query);
        const allowed = await this.scopedClasses(userId);
        const targetKey = classKey(target);

        const classInfo = allowed.find((item) => classKey(item) === targetKey);
        if (!classInfo)
            return fail("This section is not assigned to you.", 403, ERROR_CODES.FORBIDDEN);

        const studentUserIds = await getStudentUserIdsForClasses([classInfo]);
        const [profiles, users] = await Promise.all([
            Student.find({ userId: { $in: studentUserIds } }).select("userId rollNumber semester section").lean(),
            User.find({ _id: { $in: studentUserIds } }).select("name email phoneNo").lean(),
        ]);
        const userMap = new Map(users.map((user) => [String(user._id), user]));

        // Teams the students belong to (only the ones in a usable state).
        const teams = await teamModel
            .find({
                status: { $ne: "CANCELLED" },
                $or: [{ leaderId: { $in: studentUserIds } }, { memberIds: { $in: studentUserIds } }],
            })
            .lean();
        const teamByStudent = new Map<string, (typeof teams)[number]>();
        for (const team of teams) {
            teamByStudent.set(String(team.leaderId), team);
            for (const memberId of team.memberIds) teamByStudent.set(String(memberId), team);
        }

        const leaderIds = [...new Set(teams.map((team) => String(team.leaderId)))];
        const leaders = await User.find({ _id: { $in: leaderIds } }).select("name").lean();
        const leaderName = new Map(leaders.map((leader) => [String(leader._id), leader.name]));

        // Latest live application per team.
        const applications = await projectApplicationModel
            .find({
                teamId: { $in: teams.map((team) => team._id) },
                status: { $in: ACTIVE_APPLICATION_STATUSES },
            })
            .populate("projectId", "title domain")
            .populate("mentorId", "name")
            .sort({ createdAt: -1 })
            .lean();
        const applicationByTeam = new Map<string, (typeof applications)[number]>();
        for (const application of applications) {
            const key = String(application.teamId);
            if (!applicationByTeam.has(key)) applicationByTeam.set(key, application);
        }

        const ppts = await projectPPTModel
            .find({ applicationId: { $in: [...applicationByTeam.values()].map((app) => app._id) } })
            .select("applicationId status latestVersionNumber updatedAt")
            .lean();
        const pptByApplication = new Map(ppts.map((ppt) => [String(ppt.applicationId), ppt]));

        const students = profiles
            .map((profile) => {
                const user = userMap.get(String(profile.userId));
                const team = teamByStudent.get(String(profile.userId));
                const application = team ? applicationByTeam.get(String(team._id)) : undefined;
                const ppt = application ? pptByApplication.get(String(application._id)) : undefined;
                const populatedProject: any = application?.projectId;
                const populatedMentor: any = application?.mentorId;

                return {
                    studentId: profile.userId,
                    name: user?.name ?? "Unknown",
                    email: user?.email ?? "",
                    phoneNo: user?.phoneNo ?? "",
                    rollNumber: profile.rollNumber,
                    team: team
                        ? {
                              teamId: team._id,
                              role: String(team.leaderId) === String(profile.userId) ? "LEADER" : "MEMBER",
                              leaderName: leaderName.get(String(team.leaderId)) ?? "",
                              size: 1 + team.memberIds.length,
                          }
                        : null,
                    project: application
                        ? {
                              applicationId: application._id,
                              title:
                                  populatedProject?.title ??
                                  application.projectDetails?.title ??
                                  "Untitled project",
                              status: application.status,
                              mentorName: populatedMentor?.name ?? "",
                          }
                        : null,
                    ppt: ppt
                        ? {
                              pptId: ppt._id,
                              status: ppt.status,
                              latestVersionNumber: ppt.latestVersionNumber,
                              updatedAt: ppt.updatedAt,
                          }
                        : null,
                };
            })
            .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }));

        return {
            class: { department: classInfo.department, semester: classInfo.semester, section: classInfo.section },
            totalStudents: students.length,
            students,
        };
    }
}

export = new LabFacultyService();
