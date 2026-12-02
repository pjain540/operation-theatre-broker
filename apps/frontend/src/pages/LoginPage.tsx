import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiLogin, apiRegisterUser } from "../api/client";
import { useAuth } from "../context/AuthContext";

const LoginPage: React.FC = () => {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [mode, setMode] = useState<"login" | "register">("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setInfo(null);
        setLoading(true);
        try {
            if (mode === "register") {
                await apiRegisterUser({ name, email, password });
                setInfo("Account created! You can now sign in.");
                setMode("login");
            } else {
                const { token, user } = await apiLogin(email, password);
                login(token, user);
                navigate(
                    user.roles.includes("AUDITOR") && user.roles.length === 1
                        ? "/audit"
                        : "/dashboard"
                );
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Authentication failed");
        } finally {
            setLoading(false);
        }
    };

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
                    <h2 style={{ margin: "0 0 6px" }}>
                        {mode === "login" ? "Welcome Back" : "Create Account"}
                    </h2>
                    <p
                        style={{
                            color: "var(--muted)",
                            fontSize: 13,
                            margin: "0 0 20px"
                        }}
                    >
                        {mode === "login"
                            ? "Sign in to your hospital account"
                            : "Register a new scheduler account"}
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
                        <div>
                            <label
                                style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    display: "block",
                                    marginBottom: 4
                                }}
                            >
                                Password
                            </label>
                            <input
                                className="input"
                                type="password"
                                placeholder="Enter password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>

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
                                  : "Sign Up"}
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
                                    onClick={() => setMode("register")}
                                >
                                    Sign Up
                                </button>
                            </>
                        ) : (
                            <>
                                Already registered?{" "}
                                <button
                                    type="button"
                                    style={{
                                        background: "none",
                                        border: "none",
                                        color: "var(--primary)",
                                        cursor: "pointer",
                                        fontWeight: 600
                                    }}
                                    onClick={() => setMode("login")}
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
