import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import skitLogo from "../../assets/skit-logo.jpg";
import { getUserRole } from "../../services/auth";
import { registerAdmin } from "../../services/authService";
import "./Login.css";

function AdminRegistration() {
    const navigate = useNavigate();
    const role = getUserRole();
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    if (role) return <Navigate to={`/${role}/dashboard`} replace />;

    async function handleSubmit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const { name, email, department, phoneNo, password, confirmPassword, setupCode } = Object.fromEntries(form);
        setError("");

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setSaving(true);
        try {
            const admin = await registerAdmin({ name, email, department, phoneNo: phoneNo || undefined, password, setupCode });
            navigate("/login", { replace: true, state: { adminRegistered: true, email: admin.email } });
        } catch (error) {
            setError(error.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="login-page">
            <div className="login-card">
                <img src={skitLogo} alt="SKIT Jaipur" className="login-logo" />
                <h1>Register Admin</h1>
                <p className="login-subtitle">Use your SKIT email and the admin setup code.</p>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label htmlFor="admin-name">Full Name</label>
                        <input id="admin-name" name="name" autoComplete="name" required disabled={saving} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="admin-email">College Email</label>
                        <input id="admin-email" name="email" type="email" autoComplete="username" required disabled={saving} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="admin-department">Department</label>
                        <input id="admin-department" name="department" required disabled={saving} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="admin-phone">Mobile Number (optional)</label>
                        <input id="admin-phone" name="phoneNo" type="tel" inputMode="numeric" autoComplete="tel-national"
                            pattern="[0-9]{10}" title="Enter a 10-digit mobile number" maxLength={10} disabled={saving} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="admin-password">Password</label>
                        <input id="admin-password" name="password" type="password" autoComplete="new-password"
                            minLength={8} maxLength={15} placeholder="8 to 15 characters" required disabled={saving} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="admin-confirm-password">Confirm Password</label>
                        <input id="admin-confirm-password" name="confirmPassword" type="password" autoComplete="new-password"
                            required disabled={saving} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="admin-setup-code">Admin Setup Code</label>
                        <input id="admin-setup-code" name="setupCode" type="password" autoComplete="off" required disabled={saving} />
                    </div>

                    {error && <p className="login-error" role="alert">{error}</p>}
                    <button type="submit" className="login-button" disabled={saving}>
                        {saving ? "Creating Account…" : "Create Admin Account"}
                    </button>
                </form>

                <Link className="login-alternate-link" to="/login">Back to Login</Link>
            </div>
        </div>
    );
}

export default AdminRegistration;
