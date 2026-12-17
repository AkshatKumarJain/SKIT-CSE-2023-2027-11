import mongoose, { HydratedDocument } from "mongoose";
export const TEAM_STATUSES = ["FORMING", "COMPLETED", "CANCELLED"] as const;
export type TeamStatus = (typeof TEAM_STATUSES)[number];
export const MIN_TEAM_SIZE = 2;
export const MAX_TEAM_SIZE = 3;
export const MAX_ADDITIONAL_MEMBERS = MAX_TEAM_SIZE - 1;
export interface ITeam {
  _id: mongoose.Types.ObjectId;
  leaderId: mongoose.Types.ObjectId;
  memberIds: mongoose.Types.ObjectId[];
  status: TeamStatus;
  createdAt?: Date;
  updatedAt?: Date;
}
export type TeamDocument = HydratedDocument<ITeam>;
