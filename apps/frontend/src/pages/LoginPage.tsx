import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    apiForgotPassword,
    apiLogin,
    apiRegisterUser,
    apiResetPassword
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

type AuthMode = "login" | "register" | "forgot" | "reset";

const LoginPage: React.FC = () => {
    const { login } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const [mode, setMode] = useState<AuthMode>("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [resetToken, setResetToken] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const switchMode = (next: AuthMode) => {
        setError(null);
        setInfo(null);
        setMode(next);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setInfo(null);
        setLoading(true);
        try {
            if (mode === "register") {
                await apiRegisterUser({ name, email, password });
                setInfo("Account created! You can now sign in.");
                toast.success("Account created! Please sign in.");
                setMode("login");
            } else if (mode === "forgot") {
                const res = await apiForgotPassword(email);
                const generated = res.data?.resetToken ?? "";
                if (generated) {
                    setResetToken(generated);
                }
                setInfo(res.message);
                toast.info(res.message);
                setMode("reset");
            } else if (mode === "reset") {
                const res = await apiResetPassword(resetToken, password);
                setInfo(res.message);
                toast.success(res.message);
                setPassword("");
                setResetToken("");
                setMode("login");
            } else {
                const { token, user } = await apiLogin(email, password);
                login(token, user);
                toast.success(`Welcome back, ${user.name}!`);
                navigate(
                    user.roles.includes("AUDITOR") && user.roles.length === 1
                        ? "/audit"
                        : "/dashboard"
                );
            }
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Authentication failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    const heading =
        mode === "login"
            ? "Welcome Back"
            : mode === "register"
              ? "Create Account"
              : mode === "forgot"
                ? "Forgot Password"
                : "Reset Password";

    const subtitle =
        mode === "login"
            ? "Sign in to your hospital account"
            : mode === "register"
              ? "Register a new scheduler account"
              : mode === "forgot"
                ? "Enter your email to generate a reset token"
                : "Enter your reset token and new password";

    return (
        <div className="login-shell">
            <div className="login-hero">
                <div style={{ fontSize: 34, marginBottom: 12 }}>~^~</div>
                <h1 style={{ fontSize: 34, margin: "0 0 12px" }}>
                    Operating Theatre Slot Broker
                </h1>
                <p style={{ fontSize: 16, opacity: 0.85, maxWidth: 420 }}>
                    Book. Coordinate. Optimize. Atomic multi-resource scheduling
                    with priority preemption and a tamper-evident audit ledger.
                </p>
            </div>

            <div className="login-form-pane">
                <div className="login-card">
                    <h2 style={{ margin: "0 0 6px" }}>{heading}</h2>
                    <p
                        style={{
                            color: "var(--muted)",
                            fontSize: 13,
                            margin: "0 0 20px"
                        }}
                    >
                        {subtitle}
                    </p>

                    <form
                        onSubmit={handleSubmit}
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 12
                        }}
                    >
                        {mode === "register" && (
                            <div>
                                <label
                                    style={{
                                        fontSize: 12,
                                        fontWeight: 600,
                                        display: "block",
                                        marginBottom: 4
                                    }}
                                >
                                    Full Name
                                </label>
                                <input
                                    className="input"
                                    type="text"
                                    placeholder="Dr. Jane Smith"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    required
                                />
                            </div>
                        )}

                        {(mode === "login" ||
                            mode === "register" ||
                            mode === "forgot") && (
                            <div>
                                <label
                                    style={{
                                        fontSize: 12,
                                        fontWeight: 600,
                                        display: "block",
                                        marginBottom: 4
                                    }}
                                >
                                    Email address
                                </label>
                                <input
                                    className="input"
                                    type="email"
                                    placeholder="you@hospital.org"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </div>
                        )}

                        {mode === "reset" && (
                            <div>
                                <label
                                    style={{
                                        fontSize: 12,
                                        fontWeight: 600,
                                        display: "block",
                                        marginBottom: 4
                                    }}
                                >
                                    Reset Token
                                </label>
                                <input
                                    className="input"
                                    type="text"
                                    placeholder="Paste 15-minute reset token"
                                    value={resetToken}
                                    onChange={(e) =>
                                        setResetToken(e.target.value)
                                    }
                                    required
                                />
                            </div>
                        )}

                        {(mode === "login" ||
                            mode === "register" ||
                            mode === "reset") && (
                            <div>
                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        marginBottom: 4
                                    }}
                                >
                                    <label
                                        style={{
                                            fontSize: 12,
                                            fontWeight: 600
                                        }}
                                    >
                                        {mode === "reset"
                                            ? "New Password"
                                            : "Password"}
                                    </label>
                                    {mode === "login" && (
                                        <button
                                            type="button"
                                            onClick={() => switchMode("forgot")}
                                            style={{
                                                background: "none",
                                                border: "none",
                                                color: "var(--primary)",
                                                cursor: "pointer",
                                                fontSize: 12,
                                                fontWeight: 600,
                                                padding: 0
                                            }}
                                        >
                                            Forgot password?
                                        </button>
                                    )}
                                </div>
                                <div style={{ position: "relative" }}>
                                    <input
                                        className="input"
                                        style={{ paddingRight: 38 }}
                                        type={
                                            showPassword ? "text" : "password"
                                        }
                                        placeholder="Enter password"
                                        value={password}
                                        onChange={(e) =>
                                            setPassword(e.target.value)
                                        }
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowPassword((v) => !v)
                                        }
                                        aria-label={
                                            showPassword
                                                ? "Hide password"
                                                : "Show password"
                                        }
                                        style={{
                                            position: "absolute",
                                            right: 8,
                                            top: "50%",
                                            transform: "translateY(-50%)",
                                            background: "none",
                                            border: "none",
                                            cursor: "pointer",
                                            color: "var(--muted)",
                                            padding: 4,
                                            display: "flex",
                                            alignItems: "center"
                                        }}
                                    >
                                        {showPassword ? (
                                            <svg
                                                width="16"
                                                height="16"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                            >
                                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                                                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                                                <line
                                                    x1="1"
                                                    y1="1"
                                                    x2="23"
                                                    y2="23"
                                                />
                                            </svg>
                                        ) : (
                                            <svg
                                                width="16"
                                                height="16"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                            >
                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                                <circle cx="12" cy="12" r="3" />
                                            </svg>
                                        )}
                                    </button>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div style={{ color: "#dc2626", fontSize: 13 }}>
                                {error}
                            </div>
                        )}
                        {info && (
                            <div style={{ color: "#16a34a", fontSize: 13 }}>
                                {info}
                            </div>
                        )}

                        <button
                            type="submit"
                            className="btn btn-primary"
                            style={{ justifyContent: "center", padding: "10px" }}
                            disabled={loading}
                        >
                            {loading
                                ? "Please wait..."
                                : mode === "login"
                                  ? "Sign In"
                                  : mode === "register"
                                    ? "Sign Up"
                                    : mode === "forgot"
                                      ? "Send Reset Token"
                                      : "Reset Password"}
                        </button>
                    </form>

                    <div
                        style={{
                            textAlign: "center",
                            marginTop: 16,
                            fontSize: 13,
                            color: "var(--muted)"
                        }}
                    >
                        {mode === "login" ? (
                            <>
                                Don&apos;t have an account?{" "}
                                <button
                                    type="button"
                                    style={{
                                        background: "none",
                                        border: "none",
                                        color: "var(--primary)",
                                        cursor: "pointer",
                                        fontWeight: 600
                                    }}
                                    onClick={() => switchMode("register")}
                                >
                                    Sign Up
                                </button>
                            </>
                        ) : (
                            <>
                                Back to{" "}
                                <button
                                    type="button"
                                    style={{
                                        background: "none",
                                        border: "none",
                                        color: "var(--primary)",
                                        cursor: "pointer",
                                        fontWeight: 600
                                    }}
                                    onClick={() => switchMode("login")}
                                >
                                    Sign In
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
