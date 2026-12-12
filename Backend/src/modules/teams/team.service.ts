import mongoose from "mongoose";
import teamModel from "./team.model";
import requestModel from "../teamRequests/teamRequest.model";
import Student from "../students/student.model";
import userModel from "../users/user.model";
import type { IUser, UserDocument } from "../users/user.type";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import {
  type ITeam,
  MAX_ADDITIONAL_MEMBERS,
  MAX_TEAM_SIZE,
  MIN_TEAM_SIZE,
} from "./team.type";
import { sendEmail } from "../../config/nodemailer";

const active = ["FORMING", "COMPLETED"] as const;
const sid = (x: mongoose.Types.ObjectId | string) => x.toString();
const memberFields = "name email department phoneNo";

class TeamService {
  private fail(
    message: string,
    status = 400,
    code: string = ERROR_CODES.VALIDATION_ERROR,
  ): never {
    throw new AppError(message, status, code);
  }
  private async student(uid: string) {
    const u = await userModel.findById(uid);
    if (!u) this.fail("Student not found", 404, ERROR_CODES.STUDENT_NOT_FOUND);
    if (u.role !== "student")
      this.fail(
        "Only students can perform team actions",
        403,
        ERROR_CODES.FORBIDDEN,
      );
    return u;
  }
  private async activeTeam(uid: mongoose.Types.ObjectId | string) {
    return teamModel.findOne({
      status: { $in: active },
      $or: [{ leaderId: uid }, { memberIds: uid }],
    });
  }
  private async section(uid: mongoose.Types.ObjectId, session: mongoose.ClientSession | null = null) {
    const profile = await Student.findOne({ userId: uid }).select("section").session(session);
    return profile?.section;
  }

  private async classmateFilter(
    viewer: UserDocument,
    candidates?: mongoose.Types.ObjectId[],
    session: mongoose.ClientSession | null = null,
  ): Promise<mongoose.QueryFilter<IUser>> {
    const department = viewer.department?.trim();
    const section = await this.section(viewer._id, session);
    if (!department || !section) return { _id: { $in: [] } };

    const profiles = await Student.find({
      section,
      ...(candidates ? { userId: { $in: candidates } } : {}),
    }).select("userId -_id").session(session).lean();
    const escapedDepartment = department.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return {
      _id: { $in: profiles.map((profile) => profile.userId) },
      role: "student",
      department: new RegExp(`^\\s*${escapedDepartment}\\s*$`, "i"),
    };
  }

  private async requireClassmates(
    leader: UserDocument,
    members: mongoose.Types.ObjectId[],
    session: mongoose.ClientSession | null = null,
  ) {
    const filter = await this.classmateFilter(leader, members, session);
    const count = await userModel.countDocuments(filter).session(session);
    if (count !== members.length) {
      this.fail("Only students in the same department and section can form a team.");
    }
  }

  private async teamDetails(team: mongoose.HydratedDocument<ITeam>, viewer: UserDocument) {
    const memberCount = 1 + team.memberIds.length;
    const isLeader = sid(team.leaderId) === sid(viewer._id);
    const classmates = await this.classmateFilter(viewer, [team.leaderId, ...team.memberIds]);
    const match = { $or: [{ _id: viewer._id }, classmates] };
    const populated = await team.populate([
      { path: "leaderId", select: memberFields, match },
      { path: "memberIds", select: memberFields, match },
    ]);
    return { ...populated.toObject(), memberCount, isLeader };
  }
  private async leaderTeam(uid: string, tid: string) {
    if (!mongoose.isValidObjectId(tid)) this.fail("Invalid team id");
    const t = await teamModel.findById(tid);
    if (!t) this.fail("Team not found", 404, ERROR_CODES.NOT_FOUND);
    if (sid(t.leaderId) !== uid)
      this.fail(
        "Only the team leader can perform this action",
        403,
        ERROR_CODES.FORBIDDEN,
      );
    if (t.status === "CANCELLED") this.fail("Team is cancelled");
    return t;
  }
  // Best-effort notification: a failed send must never fail the action
  // that triggered it (same behaviour as the new-request email).
  private async notify(to: string | undefined, subject: string, text: string) {
    if (!to) return;
    try {
      await sendEmail({
        from: process.env.SENDER_EMAIL || process.env.SMTP_USER,
        to,
        subject,
        text,
      });
    } catch (err) {
      console.error(`[team-request email] Failed to send "${subject}":`, err);
    }
  }
  async create(uid: string) {
    const u = await this.student(uid);
    if (await this.activeTeam(u._id))
      this.fail("Student already belongs to an active team");
    if (!(await this.section(u._id))) this.fail("Set your section in Profile before creating a team.");
    return teamModel.create({
      leaderId: u._id,
      memberIds: [],
      status: "FORMING",
    });
  }
  async mine(uid: string) {
    const viewer = await this.student(uid);
    const t = await this.activeTeam(uid);
    if (!t) this.fail("No active team found", 404, ERROR_CODES.NOT_FOUND);
    return this.teamDetails(t, viewer);
  }
  async byId(uid: string, tid: string) {
    if (!mongoose.isValidObjectId(tid)) this.fail("Invalid team id");
    const viewer = await this.student(uid);
    const t = await teamModel.findById(tid);
    if (!t) this.fail("Team not found", 404, ERROR_CODES.NOT_FOUND);
    if (sid(t.leaderId) !== uid && !t.memberIds.some((x) => sid(x) === uid))
      this.fail(
        "You are not a member of this team",
        403,
        ERROR_CODES.FORBIDDEN,
      );
    return this.teamDetails(t, viewer);
  }
  async available(uid: string) {
    const u = await this.student(uid);
    const t = await this.activeTeam(u._id);
    if (!t || sid(t.leaderId) !== uid || t.status !== "FORMING") return [];
    if (1 + t.memberIds.length >= MAX_TEAM_SIZE) return [];
    const classmates = await this.classmateFilter(u);
    const students = await userModel
      .find({
        $and: [classmates, { _id: { $nin: [u._id, ...t.memberIds] } }],
      })
      .select(memberFields)
      .sort({ name: 1 });
    const result = [];
    for (const s of students)
      if (!(await this.activeTeam(s._id))) result.push(s);
    return result;
  }
  async request(uid: string, tid: string, studentId: string) {
    const t = await this.leaderTeam(uid, tid);
    if (t.status !== "FORMING")
      this.fail("Member requests are closed for this team");
    if (!mongoose.isValidObjectId(studentId)) this.fail("Invalid student id");
    if (t.memberIds.length >= MAX_ADDITIONAL_MEMBERS)
      this.fail(
        `Maximum ${MAX_ADDITIONAL_MEMBERS} additional members allowed (team size is ${MIN_TEAM_SIZE}-${MAX_TEAM_SIZE} including the leader)`,
      );
    const leader = await this.student(uid),
      member = await this.student(studentId);
    if (sid(member._id) === uid) this.fail("Leader cannot be a member");
    if (t.memberIds.some((x) => sid(x) === sid(member._id)))
      this.fail("Student is already a team member");
    await this.requireClassmates(leader, [...t.memberIds, member._id]);
    if (await this.activeTeam(member._id))
      this.fail("Student already belongs to another active team");
    if (
      await requestModel.exists({
        teamId: t._id,
        requestedStudentId: member._id,
        status: "PENDING",
      })
    )
      this.fail("Duplicate pending request");

    const created = await requestModel.create({
      teamId: t._id,
      requesterId: t.leaderId,
      requestedStudentId: member._id,
      status: "PENDING",
    });

    // Notification only - this email never carries an accept/reject
    // action. The requested student must log in and respond through
    // the authenticated /api/team-requests/:requestId/accept|reject APIs.
    // Best-effort: a failed send must never fail request creation.
    try {
      await sendEmail({
        from: process.env.SENDER_EMAIL || process.env.SMTP_USER,
        to: member.email,
        subject: "New team-member request",
        text: `Team Leader ${leader.name} has sent you a team-member request. Please log in to the Project Allocation & Tracking application to view and respond to this request.`,
      });
    } catch (err) {
      console.error("[team-request email] Failed to send notification:", err);
    }

    return created;
  }
  async teamRequests(uid: string, tid: string) {
    if (!mongoose.isValidObjectId(tid)) this.fail("Invalid team id");
    const team = await teamModel.findById(tid);
    if (!team) this.fail("Team not found", 404, ERROR_CODES.NOT_FOUND);
    // The frontend loads this for every team member, not just the leader.
    // Non-leader members have no sent requests, so return an empty list
    // instead of a 403 that broke the whole Team Selection page for them.
    if (
      sid(team.leaderId) !== uid &&
      team.memberIds.some((x) => sid(x) === uid)
    )
      return [];
    const t = await this.leaderTeam(uid, tid);
    const leader = await this.student(uid);
    const match = await this.classmateFilter(leader);
    const requests = await requestModel
      .find({ teamId: t._id })
      .sort({ createdAt: -1 })
      .populate({ path: "requestedStudentId", select: memberFields, match });
    return requests.filter((request) => request.requestedStudentId);
  }
  async received(uid: string) {
    const student = await this.student(uid);
    const match = await this.classmateFilter(student);
    const requests = await requestModel
      .find({ requestedStudentId: uid })
      .sort({ createdAt: -1 })
      .populate("teamId", "status")
      .populate({ path: "requesterId", select: memberFields, match });
    return requests.filter((request) => request.requesterId);
  }
  private async pending(uid: string, rid: string) {
    if (!mongoose.isValidObjectId(rid)) this.fail("Invalid request id");
    const r = await requestModel.findById(rid);
    if (!r) this.fail("Team request not found", 404, ERROR_CODES.NOT_FOUND);
    if (r.status !== "PENDING") this.fail("Request has already been processed");
    if (sid(r.requestedStudentId) !== uid)
      this.fail(
        "Only the requested student can respond",
        403,
        ERROR_CODES.FORBIDDEN,
      );
    return r;
  }
  async accept(uid: string, rid: string) {
    const r = await this.pending(uid, rid);
    const session = await mongoose.startSession();
    try {
      let result;
      let leaderEmail: string | undefined;
      let memberName = "";
      await session.withTransaction(async () => {
        const fresh = await requestModel
          .findOne({ _id: r._id, status: "PENDING" })
          .session(session);
        if (!fresh) this.fail("Request has already been processed");
        const t = await teamModel
          .findOne({
            _id: fresh.teamId,
            status: "FORMING",
            $expr: { $lt: [{ $size: "$memberIds" }, MAX_ADDITIONAL_MEMBERS] },
          })
          .session(session);
        if (!t)
          this.fail("Team has reached maximum capacity or is unavailable");
        const member = await userModel.findById(uid).session(session);
        if (!member || member.role !== "student")
          this.fail("Student not found", 404, ERROR_CODES.STUDENT_NOT_FOUND);
        if (
          await teamModel
            .findOne({
              _id: { $ne: t._id },
              status: { $in: active },
              $or: [{ leaderId: member._id }, { memberIds: member._id }],
            })
            .session(session)
        )
          this.fail("Student already belongs to another active team");
        const leader = await userModel.findById(t.leaderId).session(session);
        if (!leader || leader.role !== "student")
          this.fail(
            "Team leader not found",
            404,
            ERROR_CODES.STUDENT_NOT_FOUND,
          );
        await this.requireClassmates(leader, [...t.memberIds, member._id], session);
        const updated = await teamModel.findOneAndUpdate(
          {
            _id: t._id,
            status: "FORMING",
            $expr: { $lt: [{ $size: "$memberIds" }, MAX_ADDITIONAL_MEMBERS] },
            memberIds: { $ne: member._id },
          },
          { $addToSet: { memberIds: member._id } },
          { new: true, session },
        );
        if (!updated) this.fail(`Maximum team size of ${MAX_TEAM_SIZE} students reached`);
        fresh.status = "ACCEPTED";
        await fresh.save({ session });
        result = fresh;
        leaderEmail = leader.email;
        memberName = member.name;
      });
      // Sent only after the transaction has committed.
      await this.notify(
        leaderEmail,
        "Team request accepted",
        `${memberName} has accepted your team-member request and joined your team. Please log in to the Project Allocation & Tracking application to view your team.`,
      );
      return result;
    } finally {
      await session.endSession();
    }
  }
  async reject(uid: string, rid: string) {
    const r = await this.pending(uid, rid);
    r.status = "REJECTED";
    const saved = await r.save();
    const [member, leader] = await Promise.all([
      userModel.findById(uid).select("name"),
      userModel.findById(r.requesterId).select("email"),
    ]);
    await this.notify(
      leader?.email,
      "Team request rejected",
      `${member?.name ?? "A student"} has rejected your team-member request. Please log in to the Project Allocation & Tracking application to send a request to another student.`,
    );
    return saved;
  }
  async cancel(uid: string, rid: string) {
    if (!mongoose.isValidObjectId(rid)) this.fail("Invalid request id");
    const r = await requestModel.findById(rid);
    if (!r) this.fail("Team request not found", 404, ERROR_CODES.NOT_FOUND);
    if (r.status !== "PENDING")
      this.fail("Only pending requests can be cancelled");
    const t = await teamModel.findById(r.teamId);
    if (!t) this.fail("Team not found", 404, ERROR_CODES.NOT_FOUND);
    if (sid(t.leaderId) !== uid)
      this.fail(
        "Only the team leader can cancel this request",
        403,
        ERROR_CODES.FORBIDDEN,
      );
    r.status = "CANCELLED";
    return r.save();
  }
  // Lets a leader who opened team formation by mistake dismiss the team and
  // become a regular student again. Only FORMING teams can be dismissed; once
  // a team is COMPLETED it is used by project applications.
  // The team is soft-cancelled (status CANCELLED) rather than removed so that
  // existing references (request history) stay valid. CANCELLED teams are not
  // "active", so the leader and any members who already joined are free again.
  async dismiss(uid: string, tid: string) {
    await this.student(uid);
    const t = await this.leaderTeam(uid, tid);
    if (t.status !== "FORMING")
      this.fail("Only a team that is still forming can be dismissed");
    const cancelled = await teamModel.findOneAndUpdate(
      { _id: t._id, status: "FORMING" },
      { $set: { status: "CANCELLED" } },
      { returnDocument: "after" },
    );
    if (!cancelled)
      this.fail("The team changed. Reload it before dismissing it.", 409);
    await requestModel.updateMany(
      { teamId: t._id, status: "PENDING" },
      { $set: { status: "CANCELLED" } },
    );
    return { teamId: cancelled._id, status: cancelled.status };
  }
  async complete(uid: string, tid: string) {
    const leader = await this.student(uid);
    const t = await this.leaderTeam(uid, tid);
    if (t.status !== "FORMING") this.fail("Team is not in forming state");
    const n = 1 + t.memberIds.length;
    if (n < MIN_TEAM_SIZE || n > MAX_TEAM_SIZE)
      this.fail(
        `Team must contain between ${MIN_TEAM_SIZE} and ${MAX_TEAM_SIZE} students`,
      );
    await this.requireClassmates(leader, t.memberIds);
    const team = await teamModel.findOneAndUpdate(
      { _id: t._id, status: "FORMING", memberIds: t.memberIds },
      { $set: { status: "COMPLETED" } },
      { returnDocument: "after" },
    );
    if (!team) this.fail("The team changed. Reload it before completing it.", 409);
    return this.teamDetails(team, leader);
  }
}
export = new TeamService();
