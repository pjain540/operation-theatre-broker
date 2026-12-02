import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    apiDeleteUser,
    apiFetchUsers,
    apiRegisterUser,
    apiUpdateUser,
    apiUpdateUserRoles,
    apiUpdateUserStatus
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";
import { UserDto, UserRole } from "../types/api";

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
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState("");
    const [editEmail, setEditEmail] = useState("");
    const [creating, setCreating] = useState(false);
    const [busyUser, setBusyUser] = useState<{
        id: string;
        action: "save" | "role" | "status" | "delete";
    } | null>(null);
    const [error, setError] = useState<string | null>(null);

    const usersQuery = useQuery({
        queryKey: ["users"],
        queryFn: () => apiFetchUsers(token!),
        enabled: Boolean(token)
    });

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setCreating(true);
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
        } finally {
            setCreating(false);
        }
    };

    const startEdit = (u: UserDto) => {
        setEditingId(u._id);
        setEditName(u.name);
        setEditEmail(u.email);
    };

    const handleSaveEdit = async (userId: string) => {
        if (!token) return;
        setError(null);
        setBusyUser({ id: userId, action: "save" });
        try {
            await apiUpdateUser(token, userId, {
                name: editName,
                email: editEmail
            });
            toast.success("User updated.");
            setEditingId(null);
            await queryClient.invalidateQueries({ queryKey: ["users"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Failed to update user";
            setError(msg);
            toast.error(msg);
        } finally {
            setBusyUser(null);
        }
    };

    const handleDeleteUser = async (u: UserDto) => {
        if (!token) return;
        if (!window.confirm(`Delete user "${u.name}" (${u.email})?`)) {
            return;
        }
        setError(null);
        setBusyUser({ id: u._id, action: "delete" });
        try {
            await apiDeleteUser(token, u._id);
            toast.warn(`User "${u.name}" deleted.`);
            await queryClient.invalidateQueries({ queryKey: ["users"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Failed to delete user";
            setError(msg);
            toast.error(msg);
        } finally {
            setBusyUser(null);
        }
    };

    const handleRoleChange = async (userId: string, role: UserRole) => {
        if (!token) return;
        setError(null);
        setBusyUser({ id: userId, action: "role" });
        try {
            await apiUpdateUserRoles(token, userId, [role]);
            toast.info(`Role updated to ${role}.`);
            await queryClient.invalidateQueries({ queryKey: ["users"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Failed to update role";
            setError(msg);
            toast.error(msg);
        } finally {
            setBusyUser(null);
        }
    };

    const handleToggleActive = async (userId: string, current: boolean) => {
        if (!token) return;
        setError(null);
        setBusyUser({ id: userId, action: "status" });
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
        } finally {
            setBusyUser(null);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">User Management</h1>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <RefreshButton queryKeys={[["users"]]} />
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setShowAdd((v) => !v)}
                    >
                        {showAdd ? "Close" : "+ Add User"}
                    </button>
                </div>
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
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={creating}
                        >
                            {creating ? "Creating..." : "Create User"}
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
                            {(usersQuery.data ?? []).map((u) => {
                                const isEditing = editingId === u._id;
                                return (
                                    <tr key={u._id}>
                                        <td>
                                            {isEditing ? (
                                                <input
                                                    className="input"
                                                    value={editName}
                                                    onChange={(e) =>
                                                        setEditName(
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                            ) : (
                                                <>
                                                    <strong>{u.name}</strong>
                                                    {u.isAdmin && (
                                                        <span
                                                            className="pill pill-ELECTIVE"
                                                            style={{
                                                                marginLeft: 8
                                                            }}
                                                        >
                                                            ADMIN
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </td>
                                        <td>
                                            {isEditing ? (
                                                <input
                                                    className="input"
                                                    type="email"
                                                    value={editEmail}
                                                    onChange={(e) =>
                                                        setEditEmail(
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                            ) : (
                                                u.email
                                            )}
                                        </td>
                                        <td>
                                            <select
                                                className="select"
                                                style={{ maxWidth: 210 }}
                                                value={
                                                    u.roles[0] ?? "SCHEDULER"
                                                }
                                                onChange={(e) =>
                                                    handleRoleChange(
                                                        u._id,
                                                        e.target
                                                            .value as UserRole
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
                                                {u.isActive
                                                    ? "Active"
                                                    : "Inactive"}
                                            </span>
                                        </td>
                                        <td>
                                            <div
                                                style={{
                                                    display: "flex",
                                                    gap: 6,
                                                    flexWrap: "wrap"
                                                }}
                                            >
                                                {isEditing ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn btn-primary"
                                                            disabled={
                                                                busyUser?.id ===
                                                                u._id
                                                            }
                                                            onClick={() =>
                                                                handleSaveEdit(
                                                                    u._id
                                                                )
                                                            }
                                                        >
                                                            {busyUser?.id ===
                                                                u._id &&
                                                            busyUser.action ===
                                                                "save"
                                                                ? "Saving..."
                                                                : "Save"}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn"
                                                            disabled={
                                                                busyUser?.id ===
                                                                u._id
                                                            }
                                                            onClick={() =>
                                                                setEditingId(
                                                                    null
                                                                )
                                                            }
                                                        >
                                                            Cancel
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="btn"
                                                        disabled={
                                                            busyUser?.id ===
                                                            u._id
                                                        }
                                                        onClick={() =>
                                                            startEdit(u)
                                                        }
                                                    >
                                                        Edit
                                                    </button>
                                                )}

                                                {!u.isAdmin && !isEditing && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn"
                                                            disabled={
                                                                busyUser?.id ===
                                                                u._id
                                                            }
                                                            onClick={() =>
                                                                handleToggleActive(
                                                                    u._id,
                                                                    u.isActive
                                                                )
                                                            }
                                                        >
                                                            {busyUser?.id ===
                                                                u._id &&
                                                            busyUser.action ===
                                                                "status"
                                                                ? "Updating..."
                                                                : u.isActive
                                                                  ? "Deactivate"
                                                                  : "Activate"}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-danger"
                                                            disabled={
                                                                busyUser?.id ===
                                                                u._id
                                                            }
                                                            onClick={() =>
                                                                handleDeleteUser(
                                                                    u
                                                                )
                                                            }
                                                        >
                                                            {busyUser?.id ===
                                                                u._id &&
                                                            busyUser.action ===
                                                                "delete"
                                                                ? "Deleting..."
                                                                : "Delete"}
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default UsersPage;
