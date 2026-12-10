import type { ProjectPPTStatus } from "./projectPPT.type";
import type {
    IPPTSubmissionConfig,
    PPTSubmissionPhase,
} from "./pptSubmissionConfig.type";

// Pure business rules (no database access) so they can be unit-tested and reused by
// both the enforcement code (upload endpoint) and the "what can I do?" responses.

type ConfigRules = Pick<
    IPPTSubmissionConfig,
    "status" | "startDate" | "deadline" | "revisionDeadline" | "allowLateSubmission"
>;

export type UploadMode = "INITIAL" | "REVISION";

export interface UploadPermission {
    canUpload: boolean;
    mode: UploadMode | null;
    reason: string | null;
    // HTTP status to use when this permission is enforced and denied.
    httpStatus: 403 | 409;
}

export const getSubmissionPhase = (
    config: ConfigRules | null | undefined,
    now: Date = new Date(),
): PPTSubmissionPhase | null => {
    if (!config) return null;
    if (config.status === "CLOSED") return "CLOSED";
    if (now.getTime() < new Date(config.startDate).getTime()) return "NOT_STARTED";
    if (now.getTime() > new Date(config.deadline).getTime()) return "DEADLINE_PASSED";
    return "OPEN";
};

const deny = (reason: string, httpStatus: 403 | 409 = 409): UploadPermission => ({
    canUpload: false,
    mode: null,
    reason,
    httpStatus,
});

/**
 * Decides whether a team may upload a PPT right now.
 *  - Only the team leader may upload.
 *  - A new version is allowed only when there is no PPT yet (initial submission) or the
 *    current version was rejected by the mentor (revision).
 *  - Mentor review pending, coordinator review pending, coordinator rejection and final
 *    approval all block uploads.
 */
export const evaluateUploadPermission = (input: {
    config: ConfigRules | null | undefined;
    ppt: { status: ProjectPPTStatus; latestVersionNumber: number } | null | undefined;
    isLeader: boolean;
    now?: Date;
}): UploadPermission => {
    const { config, ppt, isLeader } = input;
    const now = input.now ?? new Date();

    if (!isLeader)
        return deny("Only the team leader can upload or update the PPT", 403);

    if (ppt) {
        switch (ppt.status) {
            case "PENDING_MENTOR_REVIEW":
                return deny("The current PPT version is under mentor review");
            case "PENDING_COORDINATOR_REVIEW":
                return deny("The current PPT version is under Lab Coordinator review");
            case "REJECTED_BY_COORDINATOR":
                return deny(
                    "The Lab Coordinator rejected this PPT. The application is closed and a new project must be selected",
                );
            case "APPROVED":
                return deny("The PPT is already approved");
            default:
                break; // REVISION_REQUIRED falls through to the revision checks below
        }
    }

    if (!config)
        return deny("PPT submission has not been configured by the admin yet");
    if (config.status === "CLOSED")
        return deny("PPT submission is closed by the admin");

    if (ppt) {
        if (config.revisionDeadline && now.getTime() > new Date(config.revisionDeadline).getTime())
            return deny("The revision deadline has passed");
        return { canUpload: true, mode: "REVISION", reason: null, httpStatus: 409 };
    }

    if (now.getTime() < new Date(config.startDate).getTime())
        return deny("PPT submission has not started yet");
    if (now.getTime() > new Date(config.deadline).getTime() && !config.allowLateSubmission)
        return deny("The PPT submission deadline has passed");
    return { canUpload: true, mode: "INITIAL", reason: null, httpStatus: 409 };
};
