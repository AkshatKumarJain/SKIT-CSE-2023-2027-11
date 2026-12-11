import userModel from "../users/user.model";
import userService from "../users/user.service";

const setupCode = "private-setup-code-for-test";
const details = {
    name: " Admin User ",
    email: "ADMIN@SKIT.AC.IN",
    password: "Admin-pass-123",
    department: " CSE ",
    phoneNo: "9876543210",
};
const previousSetupCode = process.env.ADMIN_SETUP_CODE;

afterEach(() => {
    jest.restoreAllMocks();
    if (previousSetupCode === undefined) {
        delete process.env.ADMIN_SETUP_CODE;
    } else {
        process.env.ADMIN_SETUP_CODE = previousSetupCode;
    }
});

test("rejects an admin registration without a setup code", async () => {
    process.env.ADMIN_SETUP_CODE = setupCode;
    const create = jest.spyOn(userModel, "create");
    await expect(userService.createUser({ ...details, role: "admin" })).rejects.toMatchObject({ statusCode: 403 });
    expect(create).not.toHaveBeenCalled();
});

test("keeps admin registration closed when no setup code is configured", async () => {
    delete process.env.ADMIN_SETUP_CODE;
    const create = jest.spyOn(userModel, "create");
    await expect(userService.registerAdmin({ ...details, setupCode })).rejects.toMatchObject({ statusCode: 403 });
    expect(create).not.toHaveBeenCalled();
});

test("rejects a wrong admin setup code before creating an account", async () => {
    process.env.ADMIN_SETUP_CODE = setupCode;
    const create = jest.spyOn(userModel, "create");
    await expect(userService.createUser({ ...details, role: "admin", setupCode: "wrong" })).rejects.toMatchObject({ statusCode: 403 });
    expect(create).not.toHaveBeenCalled();
});

test("uses the admin role and returns a profile without credential fields", async () => {
    process.env.ADMIN_SETUP_CODE = setupCode;
    jest.spyOn(userModel, "exists").mockResolvedValue(null);
    const admin = new userModel({ ...details, name: "Admin User", role: "admin", department: "CSE" });
    const create = jest.spyOn(userModel, "create").mockResolvedValue(admin as never);

    const profile = await userService.createUser({ ...details, role: "admin", setupCode });

    expect(create).toHaveBeenCalledWith({
        name: "Admin User",
        email: "admin@skit.ac.in",
        password: details.password,
        department: "CSE",
        phoneNo: details.phoneNo,
        role: "admin",
    });
    expect(profile).toMatchObject({ email: "admin@skit.ac.in", role: "admin" });
    expect(profile).not.toHaveProperty("password");
    expect(profile).not.toHaveProperty("setupCode");
});
