import mongoose from "mongoose";

export const LAB_SEMESTERS = [7, 8] as const;
export type LabSemester = (typeof LAB_SEMESTERS)[number];

/**
 * A "class" in SKIT is identified by department + semester + section
 * (students of the same department and section form teams together).
 */
export interface ClassScope {
    department: string;
    semester: LabSemester;
    section: string;
}

/**
 * One lab faculty member assigned to one class.
 * A class can have several lab faculty, and a lab faculty member can be
 * assigned to several classes.
 */
export interface ILabFacultyAssignment extends ClassScope {
    teacherId: mongoose.Types.ObjectId; // User _id of the teacher (same id the mentorId uses)
    assignedBy: mongoose.Types.ObjectId; // User _id of the admin
    createdAt?: Date;
    updatedAt?: Date;
}

export interface ILabFacultyScope {
    /** The teacher profile has isLabFaculty = true. */
    isLabFaculty: boolean;
    /**
     * true  -> access is limited to `classes`
     * false -> legacy access to every class (isLabFaculty teacher with no
     *          assignment yet; see LAB_FACULTY_STRICT_SCOPE in labFaculty.scope.ts)
     */
    restricted: boolean;
    classes: ClassScope[];
}
