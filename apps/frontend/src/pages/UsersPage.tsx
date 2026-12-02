import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    apiFetchUsers,
    apiRegisterUser,
    apiUpdateUserRoles,
    apiUpdateUserStatus
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { UserRole } from "../types/api";

const ALL_ROLES: UserRole[] = [
    "SCHEDULER",
    "EMERGENCY_COORDINATOR",
    "AUDITOR"
];

const UsersPage: React.FC = () => {
    const { token } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();

    const [showAdd, setShowAdd] = useState(false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);

    const usersQuery = useQuery({
        queryKey: ["users"],
        queryFn: () => apiFetchUsers(token!),
        enabled: Boolean(token)
    });

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        try {
            await apiRegisterUser({ name, email, password });
            toast.success(`User "${name}" created.`);
            setName("");
            setEmail("");
            setPassword("");
            setShowAdd(false);
            await queryClient.invalidateQueries({ queryKey: ["users"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Failed to create user";
            setError(msg);
            toast.error(msg);
        }
    };

    const handleRoleChange = async (userId: string, role: UserRole) => {
        if (!token) return;
        setError(null);
        try {
            await apiUpdateUserRoles(token, userId, [role]);
            toast.info(`Role updated to ${role}.`);
            await queryClient.invalidateQueries({ queryKey: ["users"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Failed to update role";
            setError(msg);
            toast.error(msg);
        }
    };

    const handleToggleActive = async (userId: string, current: boolean) => {
        if (!token) return;
        setError(null);
        try {
            await apiUpdateUserStatus(token, userId, !current);
            if (!current) {
                toast.success("User account activated.");
            } else {
                toast.warn("User account deactivated.");
            }
            await queryClient.invalidateQueries({ queryKey: ["users"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Failed to update status";
            setError(msg);
            toast.error(msg);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">User Management</h1>
                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setShowAdd((v) => !v)}
                >
                    {showAdd ? "Close" : "+ Add User"}
                </button>
            </div>

            <div className="page-content">
                {showAdd && (
                    <form
                        onSubmit={handleCreateUser}
                        className="card"
                        style={{
                            marginBottom: 16,
                            display: "flex",
                            gap: 10,
                            flexWrap: "wrap",
                            alignItems: "end"
                        }}
                    >
                        <div style={{ flex: "1 1 180px" }}>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Name
                            </label>
                            <input
                                className="input"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                            />
                        </div>
                        <div style={{ flex: "1 1 200px" }}>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Email
                            </label>
                            <input
                                className="input"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                        <div style={{ flex: "1 1 180px" }}>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Password
                            </label>
                            <input
                                className="input"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>
                        <button type="submit" className="btn btn-primary">
                            Create User
                        </button>
                    </form>
                )}

                {error && <div className="alert-banner">{error}</div>}

                <div className="card">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Role</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(usersQuery.data ?? []).map((u) => (
                                <tr key={u._id}>
                                    <td>
                                        <strong>{u.name}</strong>
                                        {u.isAdmin && (
                                            <span
                                                className="pill pill-ELECTIVE"
                                                style={{ marginLeft: 8 }}
                                            >
                                                ADMIN
                                            </span>
                                        )}
                                    </td>
                                    <td>{u.email}</td>
                                    <td>
                                        <select
                                            className="select"
                                            style={{ maxWidth: 210 }}
                                            value={u.roles[0] ?? "SCHEDULER"}
                                            onChange={(e) =>
                                                handleRoleChange(
                                                    u._id,
                                                    e.target.value as UserRole
                                                )
                                            }
                                        >
                                            {ALL_ROLES.map((r) => (
                                                <option key={r} value={r}>
                                                    {r}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                    <td>
                                        <span
                                            className={`pill ${
                                                u.isActive
                                                    ? "pill-ACTIVE"
                                                    : "pill-INACTIVE"
                                            }`}
                                        >
                                            {u.isActive ? "Active" : "Inactive"}
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            className="btn"
                                            onClick={() =>
                                                handleToggleActive(
                                                    u._id,
                                                    u.isActive
                                                )
                                            }
                                        >
                                            {u.isActive
                                                ? "Deactivate"
                                                : "Activate"}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default UsersPage;
