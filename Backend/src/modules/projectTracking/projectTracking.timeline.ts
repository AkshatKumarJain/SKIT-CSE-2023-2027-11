// Pure functions (no database access): they turn the stored application / SRS / PPT records into
// the one chronological "what happened to this project" list shown on dashboards.

export type TimelineTone = "success" | "info" | "warning" | "danger";
export type TimelineModule = "APPLICATION" | "SRS" | "PPT";

export interface TimelineEvent {
    id: string;
    at: Date | string;
    module: TimelineModule;
    tone: TimelineTone;
    title: string;
    detail?: string;
    actor?: string;
}

export interface StageSummary {
    status: string; // NOT_SUBMITTED or the stored status
    label: string;
    nextStep: string;
    latestVersionNumber: number | null;
    updatedAt: Date | string | null;
    phase?: string | null;
    deadline?: Date | string | null;
}

const nameOf = (person: any): string | undefined => {
    if (!person) return undefined;
    if (typeof person === "string") return undefined; // an unpopulated id has no name
    return person.name || person.email || undefined;
};

const humanize = (value: string): string =>
    value
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

const APPLICATION_STAGE_LABELS: Record<string, string> = {
    ADMIN_REVIEW: "Admin review",
    ADMIN_APPROVED: "Admin review",
    MENTOR_REVIEW: "Mentor review",
    MENTOR_APPROVED: "Mentor review",
    FACULTY_REVIEW: "Faculty review",
    FACULTY_APPROVED: "Faculty review",
    ADMIN_FINAL_REVIEW: "Admin final review",
    APPROVED: "Final approval",
};

// ---------------------------------------------------------------------------
// Application (proposal / allocation) events
// ---------------------------------------------------------------------------

export const applicationEvents = (application: any): TimelineEvent[] => {
    const events: TimelineEvent[] = [];
    const projectTitle = application.projectId?.title || application.projectDetails?.title || "the project";

    if (application.submittedAt) {
        const submitted: TimelineEvent = {
            id: `app-submitted-${application._id}`,
            at: application.submittedAt,
            module: "APPLICATION",
            tone: "info",
            title: `Team applied for "${projectTitle}"`,
        };
        const leader = nameOf(application.teamId?.leaderId);
        if (leader) submitted.actor = leader;
        events.push(submitted);
    }

    (application.approvalHistory || []).forEach((entry: any, index: number) => {
        const stage = APPLICATION_STAGE_LABELS[entry.stage] || humanize(String(entry.stage));
        const approved = entry.action === "APPROVED";
        const event: TimelineEvent = {
            id: `app-history-${application._id}-${index}`,
            at: entry.actedAt,
            module: "APPLICATION",
            tone: approved ? "success" : "danger",
            title: `${stage}: ${approved ? "approved" : "rejected"}`,
        };
        const actor = nameOf(entry.approvedBy);
        if (actor) event.actor = actor;
        if (entry.comment) event.detail = entry.comment;
        events.push(event);
    });

    if (application.status === "APPROVED" && application.approvedAt) {
        events.push({
            id: `app-approved-${application._id}`,
            at: application.approvedAt,
            module: "APPLICATION",
            tone: "success",
            title: "Project allocated to the team",
        });
    }

    return events;
};

// ---------------------------------------------------------------------------
// SRS events
// ---------------------------------------------------------------------------

export const srsEvents = (srs: any): TimelineEvent[] => {
    if (!srs) return [];
    const events: TimelineEvent[] = [];

    for (const version of srs.versions || []) {
        const n = version.versionNumber;

        const uploaded: TimelineEvent = {
            id: `srs-${srs._id}-v${n}-uploaded`,
            at: version.uploadedAt,
            module: "SRS",
            tone: "info",
            title: n === 1 ? "SRS uploaded by the team leader" : `Revised SRS (version ${n}) uploaded`,
        };
        const uploader = nameOf(version.uploadedBy);
        if (uploader) uploaded.actor = uploader;
        events.push(uploaded);

        const mentor = version.mentorReview;
        if (mentor && mentor.decision && mentor.decision !== "PENDING") {
            const approved = mentor.decision === "APPROVED";
            const event: TimelineEvent = {
                id: `srs-${srs._id}-v${n}-mentor`,
                at: mentor.reviewedAt,
                module: "SRS",
                tone: approved ? "success" : "warning",
                title: approved
                    ? `SRS version ${n} approved by the mentor`
                    : `Mentor requested changes in SRS version ${n}`,
            };
            const actor = nameOf(mentor.reviewerId);
            if (actor) event.actor = actor;
            if (mentor.comment) event.detail = mentor.comment;
            events.push(event);
        }

        const lab = version.labReview;
        if (lab && lab.decision && lab.decision !== "PENDING") {
            const approved = lab.decision === "APPROVED";
            const event: TimelineEvent = {
                id: `srs-${srs._id}-v${n}-lab`,
                at: lab.reviewedAt,
                module: "SRS",
                tone: approved ? "success" : "warning",
                title: approved
                    ? `SRS version ${n} accepted by the lab faculty`
                    : `Lab faculty requested changes in SRS version ${n}`,
            };
            const actor = nameOf(lab.reviewerId);
            if (actor) event.actor = actor;
            if (lab.comment) event.detail = lab.comment;
            events.push(event);
        }
    }

    return events;
};

// ---------------------------------------------------------------------------
// PPT events
// ---------------------------------------------------------------------------

export const pptEvents = (ppt: any): TimelineEvent[] => {
    if (!ppt) return [];
    const events: TimelineEvent[] = [];

    for (const version of ppt.versions || []) {
        const n = version.versionNumber;

        const uploaded: TimelineEvent = {
            id: `ppt-${ppt._id}-v${n}-uploaded`,
            at: version.uploadedAt,
            module: "PPT",
            tone: "info",
            title: n === 1 ? "PPT uploaded by the team leader" : `Revised PPT (version ${n}) uploaded`,
        };
        const uploader = nameOf(version.uploadedBy);
        if (uploader) uploaded.actor = uploader;
        events.push(uploaded);

        const mentor = version.mentorReview;
        if (mentor && mentor.decision && mentor.decision !== "PENDING") {
            const approved = mentor.decision === "APPROVED";
            const event: TimelineEvent = {
                id: `ppt-${ppt._id}-v${n}-mentor`,
                at: mentor.reviewedAt,
                module: "PPT",
                tone: approved ? "success" : "warning",
                title: approved
                    ? `PPT version ${n} approved by the mentor`
                    : `Mentor requested changes in PPT version ${n}`,
            };
            const actor = nameOf(mentor.reviewerId);
            if (actor) event.actor = actor;
            if (mentor.comment) event.detail = mentor.comment;
            events.push(event);
        }

        const coordinator = version.coordinatorReview;
        if (coordinator && coordinator.decision && coordinator.decision !== "PENDING") {
            const approved = coordinator.decision === "APPROVED";
            const event: TimelineEvent = {
                id: `ppt-${ppt._id}-v${n}-coordinator`,
                at: coordinator.reviewedAt,
                module: "PPT",
                tone: approved ? "success" : "danger",
                title: approved
                    ? `PPT version ${n} approved by the lab faculty`
                    : `PPT version ${n} rejected by the lab faculty`,
            };
            const actor = nameOf(coordinator.reviewerId);
            if (actor) event.actor = actor;
            if (coordinator.comment) event.detail = coordinator.comment;
            events.push(event);
        }
    }

    return events;
};

/** Newest first; events without a valid date are dropped. */
export const buildTimeline = (parts: TimelineEvent[][]): TimelineEvent[] =>
    parts
        .flat()
        .filter((event) => event.at && !Number.isNaN(new Date(event.at).getTime()))
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

// ---------------------------------------------------------------------------
// "Where is it now / what happens next" for the SRS and PPT stages
// ---------------------------------------------------------------------------

const SRS_LABELS: Record<string, string> = {
    LOCKED: "Locked",
    NOT_SUBMITTED: "Not submitted",
    PENDING_MENTOR_REVIEW: "Pending mentor review",
    PENDING_LAB_REVIEW: "Pending lab faculty review",
    REVISION_REQUIRED: "Revision required",
    ACCEPTED: "Accepted",
};

const SRS_NEXT_STEP: Record<string, string> = {
    PENDING_MENTOR_REVIEW: "Waiting for the mentor to review the SRS.",
    PENDING_LAB_REVIEW: "Approved by the mentor. Waiting for the lab faculty to review.",
    REVISION_REQUIRED: "Changes were requested. The team leader needs to upload a new version.",
    ACCEPTED: "The SRS is accepted by the mentor and the lab faculty.",
};

export const describeSRS = (
    srs: any,
    config: { status?: string; phase?: string | null; allowLateSubmission?: boolean; deadline?: Date | string } | null,
    documentsUnlocked: boolean = true,
): StageSummary => {
    if (srs) {
        return {
            status: srs.status,
            label: SRS_LABELS[srs.status] || humanize(srs.status),
            nextStep: SRS_NEXT_STEP[srs.status] || "",
            latestVersionNumber: srs.latestVersionNumber ?? null,
            updatedAt: srs.updatedAt ?? null,
            phase: config?.phase ?? null,
            deadline: config?.deadline ?? null,
        };
    }

    // Documents open per team: the PPT has to be approved first, even if the admin enabled SRS upload.
    if (!documentsUnlocked) {
        return {
            status: "LOCKED",
            label: SRS_LABELS.LOCKED as string,
            nextStep: "Opens after the PPT is approved by the mentor and the lab faculty.",
            latestVersionNumber: null,
            updatedAt: null,
            phase: config?.phase ?? null,
            deadline: config?.deadline ?? null,
        };
    }

    let nextStep: string;
    if (!config) nextStep = "The admin has not enabled SRS upload yet.";
    else if (config.phase === "CLOSED") nextStep = "SRS upload is closed by the admin.";
    else if (config.phase === "NOT_STARTED") nextStep = "SRS upload has not started yet.";
    else if (config.phase === "DEADLINE_PASSED")
        nextStep = config.allowLateSubmission
            ? "The deadline has passed, but late upload is allowed. The team leader should upload the SRS now."
            : "The SRS submission deadline has passed.";
    else nextStep = "SRS upload is open. The team leader needs to upload the SRS.";

    return {
        status: "NOT_SUBMITTED",
        label: SRS_LABELS.NOT_SUBMITTED as string,
        nextStep,
        latestVersionNumber: null,
        updatedAt: null,
        phase: config?.phase ?? null,
        deadline: config?.deadline ?? null,
    };
};

const PPT_LABELS: Record<string, string> = {
    NOT_SUBMITTED: "Not submitted",
    PENDING_MENTOR_REVIEW: "Pending mentor review",
    REVISION_REQUIRED: "Revision required",
    PENDING_COORDINATOR_REVIEW: "Pending lab faculty review",
    REJECTED_BY_COORDINATOR: "Rejected by lab faculty",
    APPROVED: "Approved",
};

const PPT_NEXT_STEP: Record<string, string> = {
    NOT_SUBMITTED: "The team leader has not uploaded the PPT yet.",
    PENDING_MENTOR_REVIEW: "Waiting for the mentor to review the PPT.",
    REVISION_REQUIRED: "Changes were requested. The team leader needs to upload a new version.",
    PENDING_COORDINATOR_REVIEW: "Approved by the mentor. Waiting for the lab faculty to review.",
    REJECTED_BY_COORDINATOR: "The lab faculty rejected the PPT. A new project has to be selected.",
    APPROVED: "The PPT is approved.",
};

export const describePPT = (ppt: any): StageSummary => {
    const status = ppt?.status ?? "NOT_SUBMITTED";
    return {
        status,
        label: PPT_LABELS[status] || humanize(status),
        nextStep: PPT_NEXT_STEP[status] || "",
        latestVersionNumber: ppt?.latestVersionNumber ?? null,
        updatedAt: ppt?.updatedAt ?? null,
    };
};
