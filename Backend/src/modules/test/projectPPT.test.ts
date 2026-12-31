import mongoose from "mongoose";
import projectPPTService from "../projectPPTs/projectPPT.service";
import projectPPTModel from "../projectPPTs/projectPPT.model";

jest.mock("../projectPPTs/projectPPT.model", () => ({
    __esModule: true,
    default: {
        find: jest.fn(),
        findById: jest.fn(),
        findOneAndUpdate: jest.fn(),
        countDocuments: jest.fn(),
    },
}));

jest.mock("../projectPPTs/projectPPT.cloudinary", () => ({
    uploadPPTToCloudinary: jest.fn(),
    deletePPTFromCloudinary: jest.fn(),
    getSignedPPTUrl: jest.fn((id: string) => `https://signed.test/${id}`),
}));

const pptId = new mongoose.Types.ObjectId().toString();
const mentorId = new mongoose.Types.ObjectId().toString();
const otherMentorId = new mongoose.Types.ObjectId().toString();
const mockPPT = projectPPTModel as any;

describe("Project PPT Service", () => {
    beforeEach(() => jest.clearAllMocks());

    describe("mentorReview()", () => {
        const pendingPPT = (overrides: Record<string, unknown> = {}) => ({
            _id: new mongoose.Types.ObjectId(pptId),
            mentorId: new mongoose.Types.ObjectId(mentorId),
            status: "PENDING_MENTOR_REVIEW",
            latestVersionNumber: 1,
            versions: [{
                versionNumber: 1,
                cloudinaryPublicId: "ppt/version-1",
                mentorReview: { decision: "PENDING" },
                coordinatorReview: { decision: "PENDING" },
            }],
            ...overrides,
        });

        test("rejects an invalid PPT id", async () => {
            await expect(projectPPTService.mentorReview("bad-id", mentorId, { approved: true }))
                .rejects.toThrow("Invalid PPT id");
        });

        test("requires approved to be a boolean", async () => {
            await expect(projectPPTService.mentorReview(pptId, mentorId, {}))
                .rejects.toThrow("approved must be true or false");
        });

        test("rejects a PPT that does not exist", async () => {
            mockPPT.findById.mockResolvedValue(null);
            await expect(projectPPTService.mentorReview(pptId, mentorId, { approved: true }))
                .rejects.toThrow("PPT submission not found");
        });

        test("prevents a different mentor from reviewing", async () => {
            mockPPT.findById.mockResolvedValue(pendingPPT({ mentorId: new mongoose.Types.ObjectId(otherMentorId) }));
            await expect(projectPPTService.mentorReview(pptId, mentorId, { approved: true }))
                .rejects.toThrow("Only the assigned mentor can review this PPT");
        });

        test("rejects review when PPT is not awaiting mentor review", async () => {
            mockPPT.findById.mockResolvedValue(pendingPPT({ status: "APPROVED" }));
            await expect(projectPPTService.mentorReview(pptId, mentorId, { approved: true }))
                .rejects.toThrow("PPT is not awaiting mentor review");
        });

        test("requires a comment when mentor requests revision", async () => {
            mockPPT.findById.mockResolvedValue(pendingPPT());
            await expect(projectPPTService.mentorReview(pptId, mentorId, { approved: false }))
                .rejects.toThrow("Mentor must provide remarks when requesting a revision");
            expect(mockPPT.findOneAndUpdate).not.toHaveBeenCalled();
        });

        test("rejects review of an outdated version", async () => {
            mockPPT.findById.mockResolvedValue(pendingPPT({ latestVersionNumber: 2 }));
            await expect(projectPPTService.mentorReview(pptId, mentorId, { approved: true, versionNumber: 1 }))
                .rejects.toThrow("Version 1 is no longer current");
        });
    });

    describe("admin listing", () => {
        test("rejects an unsupported PPT status filter", async () => {
            await expect(projectPPTService.getAdminAll({ status: "NOT_A_STATUS" }))
                .rejects.toThrow("status must be one of");
            expect(mockPPT.find).not.toHaveBeenCalled();
        });

        test("returns approved PPTs using the APPROVED status filter", async () => {
            const query: any = {
                sort: jest.fn().mockReturnThis(),
                populate: jest.fn().mockReturnThis(),
            };
            // getAdminApprovedPPTs uses the shared populate chain.
            query.populate.mockReturnThis();
            mockPPT.find.mockReturnValue(query);
            const result = await projectPPTService.getAdminApprovedPPTs();
            expect(mockPPT.find).toHaveBeenCalledWith({ status: "APPROVED" });
            expect(query.sort).toHaveBeenCalledWith({ updatedAt: -1 });
            expect(result).toBeDefined();
        });
    });
});
