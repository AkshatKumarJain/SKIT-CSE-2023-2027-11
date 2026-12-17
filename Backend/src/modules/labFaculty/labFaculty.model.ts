import mongoose from "mongoose";
import { ILabFacultyAssignment } from "./labFaculty.type";

const labFacultyAssignmentSchema = new mongoose.Schema<ILabFacultyAssignment>(
    {
        teacherId: {
            type: mongoose.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        department: {
            type: String,
            required: true,
            trim: true,
        },
        semester: {
            type: Number,
            enum: [7, 8],
            required: true,
        },
        section: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
        },
        assignedBy: {
            type: mongoose.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    { timestamps: true }
);

// A teacher can be assigned to a class only once.
labFacultyAssignmentSchema.index(
    { teacherId: 1, department: 1, semester: 1, section: 1 },
    { unique: true }
);

// Fast "who are the lab faculty of this class" lookups.
labFacultyAssignmentSchema.index({ department: 1, semester: 1, section: 1 });

export default mongoose.model<ILabFacultyAssignment>(
    "LabFacultyAssignment",
    labFacultyAssignmentSchema
);
