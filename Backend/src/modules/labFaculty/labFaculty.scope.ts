import mongoose from "mongoose";
import Teacher from "../teachers/teacher.model";
import Student from "../students/student.model";
import User from "../users/user.model";
import LabFacultyAssignment from "./labFaculty.model";
import type { ClassScope, ILabFacultyScope, LabSemester } from "./labFaculty.type";

/**
 * Migration switch.
 *
 * false (default): a teacher with isLabFaculty = true but NO class assigned yet keeps
 *                  the old behaviour (can review PPTs of every class). This keeps the
 *                  current setup working until the admin has assigned sections.
 * true:            a lab faculty member only ever sees the classes assigned to them.
 *
 * Set LAB_FACULTY_STRICT_SCOPE=true in .env once assignments are done.
 */
const isStrictScope = () => process.env.LAB_FACULTY_STRICT_SCOPE === "true";

export const classKey = (scope: ClassScope) =>
    `${scope.department.trim().toLowerCase()}|${scope.semester}|${scope.section.trim().toUpperCase()}`;

/** What a teacher may see as lab faculty. */
export async function getLabFacultyScope(userId: string): Promise<ILabFacultyScope> {
    if (!mongoose.isValidObjectId(userId)) {
        return { isLabFaculty: false, restricted: true, classes: [] };
    }

    const teacher = await Teacher.findOne({ userId }).select("isLabFaculty").lean();
    if (!teacher?.isLabFaculty) {
        return { isLabFaculty: false, restricted: true, classes: [] };
    }

    const rows = await LabFacultyAssignment.find({ teacherId: userId })
        .sort({ department: 1, semester: 1, section: 1 })
        .lean();

    const classes: ClassScope[] = rows.map((row) => ({
        department: row.department,
        semester: row.semester as LabSemester,
        section: row.section,
    }));

    if (classes.length === 0 && !isStrictScope()) {
        return { isLabFaculty: true, restricted: false, classes: [] };
    }

    return { isLabFaculty: true, restricted: true, classes };
}

/** user _id -> trimmed department, for the given user ids. */
async function departmentsOf(userIds: mongoose.Types.ObjectId[]) {
    const users = await User.find({ _id: { $in: userIds } })
        .select("department")
        .lean();
    return new Map(users.map((user) => [String(user._id), (user.department ?? "").trim()]));
}

/** User ids of every student that belongs to one of the given classes. */
export async function getStudentUserIdsForClasses(
    classes: ClassScope[]
): Promise<mongoose.Types.ObjectId[]> {
    if (classes.length === 0) return [];

    const wanted = new Set(classes.map(classKey));

    const students = await Student.find({
        $or: classes.map((item) => ({ semester: item.semester, section: item.section.trim().toUpperCase() })),
    })
        .select("userId semester section")
        .lean();

    const departments = await departmentsOf(students.map((student) => student.userId));

    return students
        .filter((student) => {
            const department = departments.get(String(student.userId));
            if (!department || !student.section) return false;
            return wanted.has(
                classKey({
                    department,
                    semester: student.semester as LabSemester,
                    section: student.section,
                })
            );
        })
        .map((student) => student.userId);
}

/** Is this student (user id) inside one of the classes? */
export async function isStudentInClasses(
    studentUserId: string,
    classes: ClassScope[]
): Promise<boolean> {
    if (classes.length === 0 || !mongoose.isValidObjectId(studentUserId)) return false;

    const student = await Student.findOne({ userId: studentUserId })
        .select("userId semester section")
        .lean();
    if (!student?.section) return false;

    const user = await User.findById(studentUserId).select("department").lean();
    const department = (user?.department ?? "").trim();
    if (!department) return false;

    const key = classKey({
        department,
        semester: student.semester as LabSemester,
        section: student.section,
    });

    return classes.some((item) => classKey(item) === key);
}
