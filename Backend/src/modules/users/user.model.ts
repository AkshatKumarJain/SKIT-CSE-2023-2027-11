import { IUser, UserDocument } from "./user.type";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

const userSchema = new mongoose.Schema<IUser>(
    {
        name: {
            type: String,
            required: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            index: true,
            lowercase: true
        },
        password: {
            type: String,
            required: true,
            min: [6, "Password must be of atleast 6 characters."],
            max: [15, "Password cannot exceed 15 characters."]
        },
        profilePhotoUrl: {
            type: String,
            default: null
        },
        profilePhotoPublicId: {
            type: String,
            default: null
        },
        role: {
            type: String,
            enum: ["student", "teacher", "admin"],
            default: "student"
        },
        phoneNo: {
            type: String,
            default: ""
        },
        department: {
            type: String,
            required: true
        }
        // resetOTP: {
        //     type: String,
        //     default: ""
        // },
        // resetOTPExpiresAt: {
        //     type: Number,
        //     default: 0
        // }
    }, 
    {timestamps: true}
);

userSchema.pre("save", async function () {
    if (this.isModified("password")) {
        this.password = await bcrypt.hash(this.password, 10);
    }
});

userSchema.methods.comparePassword = async function (this: UserDocument,
    password: string
): Promise<boolean> {
    return bcrypt.compare(password, this.password);
}

export default mongoose.model<IUser>("User", userSchema);
