import type { ProjectSRSStatus } from "./projectSRS.type";
import { PROJECT_DOCUMENTS_LOCKED_REASON } from "../projectDocuments/projectDocuments.gate";
import type {
    ISRSSubmissionConfig,
    SRSSubmissionPhase,
} from "./srsSubmissionConfig.type";

// Pure business rules (no database access) so they can be unit-tested and reused by both the
// enforcement code (upload endpoint) and the "what can I do?" responses.

type ConfigRules = Pick<
    ISRSSubmissionConfig,
    "status" | "startDate" | "deadline" | "revisionDeadline" | "allowLateSubmission"
>;

export type SRSUploadMode = "INITIAL" | "REVISION";

export interface SRSUploadPermission {
    canUpload: boolean;
    mode: SRSUploadMode | null;
    reason: string | null;
    // HTTP status to use when this permission is enforced and denied.
    httpStatus: 403 | 409;
}

export const getSRSSubmissionPhase = (
    config: ConfigRules | null | undefined,
    now: Date = new Date(),
): SRSSubmissionPhase | null => {
    if (!config) return null;
    if (config.status === "CLOSED") return "CLOSED";
    if (now.getTime() < new Date(config.startDate).getTime()) return "NOT_STARTED";
    if (now.getTime() > new Date(config.deadline).getTime()) return "DEADLINE_PASSED";
    return "OPEN";
};

const deny = (reason: string, httpStatus: 403 | 409 = 409): SRSUploadPermission => ({
    canUpload: false,
    mode: null,
    reason,
    httpStatus,
});

/**
 * Decides whether a team may upload an SRS right now.
 *  - Only the team leader may upload.
 *  - The team's documents must be unlocked: its PPT has to be approved first (even if the admin
 *    has opened SRS submission).
 *  - A new version is allowed only when there is no SRS yet (initial submission) or the current
 *    version was sent back for revision by the mentor or the lab faculty.
 *  - Pending reviews and a final acceptance block uploads.
 */
export const evaluateSRSUploadPermission = (input: {
    config: ConfigRules | null | undefined;
    srs: { status: ProjectSRSStatus; latestVersionNumber: number } | null | undefined;
    isLeader: boolean;
    documentsUnlocked: boolean;
    now?: Date;
}): SRSUploadPermission => {
    const { config, srs, isLeader, documentsUnlocked } = input;
    const now = input.now ?? new Date();

    if (!isLeader) return deny("Only the team leader can upload or update the SRS", 403);
    if (!documentsUnlocked) return deny(PROJECT_DOCUMENTS_LOCKED_REASON);

    if (srs) {
        switch (srs.status) {
            case "PENDING_MENTOR_REVIEW":
                return deny("The current SRS version is under mentor review");
            case "PENDING_LAB_REVIEW":
                return deny("The current SRS version is under lab faculty review");
            case "ACCEPTED":
                return deny("The SRS is already accepted");
            default:
                break; // REVISION_REQUIRED falls through to the revision checks below
        }
    }

    if (!config) return deny("SRS submission has not been enabled by the admin yet");
    if (config.status === "CLOSED") return deny("SRS submission is closed by the admin");

    if (srs) {
        if (config.revisionDeadline && now.getTime() > new Date(config.revisionDeadline).getTime())
            return deny("The revision deadline has passed");
        return { canUpload: true, mode: "REVISION", reason: null, httpStatus: 409 };
    }

    if (now.getTime() < new Date(config.startDate).getTime())
        return deny("SRS submission has not started yet");
    if (now.getTime() > new Date(config.deadline).getTime() && !config.allowLateSubmission)
        return deny("The SRS submission deadline has passed");
    return { canUpload: true, mode: "INITIAL", reason: null, httpStatus: 409 };
};
