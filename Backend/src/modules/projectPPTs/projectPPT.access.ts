import teacherModel from "../teachers/teacher.model";
import teamModel from "../teams/team.model";

/**
 * The Lab Coordinator is a teacher whose profile has isLabFaculty = true.
 * (A literal "lab_coordinator" role in the token is also accepted.)
 */
export const isLabCoordinator = async (userId: string, role?: string): Promise<boolean> => {
    if (role === "lab_coordinator") return true;
    if (role !== "teacher") return false;
    return !!(await teacherModel.exists({ userId, isLabFaculty: true }));
};

/** Ids of every team the user leads or belongs to. */
export const getUserTeamIds = async (userId: string) => {
    const teams = await teamModel
        .find({ $or: [{ leaderId: userId }, { memberIds: userId }] })
        .select("_id")
        .lean();
    return teams.map((team) => team._id);
};
