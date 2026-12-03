import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    apiFetchAllPermissions,
    apiResetRolePermissions,
    apiUpdateRolePermissions
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";
import { Permission, UserRole } from "../types/api";

const ROLES: UserRole[] = ["SCHEDULER", "EMERGENCY_COORDINATOR", "AUDITOR"];

const PermissionsPage: React.FC = () => {
    const { token } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();

    const [draft, setDraft] = useState<Record<UserRole, Permission[]> | null>(
        null
    );
    const [savingRole, setSavingRole] = useState<UserRole | null>(null);
    const [resetting, setResetting] = useState(false);

    const matrixQuery = useQuery({
        queryKey: ["permissionsMatrix"],
        queryFn: () => apiFetchAllPermissions(token!),
        enabled: Boolean(token)
    });

    useEffect(() => {
        if (matrixQuery.data) {
            setDraft(matrixQuery.data.rolePermissions);
        }
    }, [matrixQuery.data]);

    const togglePermission = (role: UserRole, perm: Permission) => {
        setDraft((prev) => {
            if (!prev) return prev;
            const current = prev[role] ?? [];
            const exists = current.includes(perm);
            const next = exists
                ? current.filter((p) => p !== perm)
                : [...current, perm];
            return { ...prev, [role]: next };
        });
    };

    const handleSaveRole = async (role: UserRole) => {
        if (!token || !draft) return;
        setSavingRole(role);
        try {
            await apiUpdateRolePermissions(token, role, draft[role] ?? []);
            toast.success(`Permissions saved for ${role}.`);
            await queryClient.invalidateQueries({
                queryKey: ["permissionsMatrix"]
            });
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : "Failed to save permissions"
            );
        } finally {
            setSavingRole(null);
        }
    };

    const handleResetDefaults = async () => {
        if (!token) return;
        if (
            !window.confirm(
                "Reset all role permissions back to default settings?"
            )
        ) {
            return;
        }
        setResetting(true);
        try {
            const defaults = await apiResetRolePermissions(token);
            setDraft(defaults);
            toast.info("All role permissions reset to defaults.");
            await queryClient.invalidateQueries({
                queryKey: ["permissionsMatrix"]
            });
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : "Failed to reset permissions"
            );
        } finally {
            setResetting(false);
        }
    };

    const matrix = matrixQuery.data;

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Roles &amp; Permissions</h1>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <RefreshButton queryKeys={[["permissionsMatrix"]]} />
                    <button
                        type="button"
                        className="btn"
                        disabled={resetting || savingRole !== null}
                        onClick={handleResetDefaults}
                    >
                        {resetting ? "Resetting..." : "Reset to Defaults"}
                    </button>
                </div>
            </div>

            <div className="page-content">
                <div className="card">
                    <p
                        style={{
                            color: "var(--muted)",
                            fontSize: 13,
                            marginTop: 0
                        }}
                    >
                        Assign granular permissions to each hospital role.
                        Existing default permissions are pre-loaded; Admin
                        accounts always retain full access.
                    </p>

                    {matrix && draft && (
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Permission</th>
                                    {ROLES.map((role) => (
                                        <th
                                            key={role}
                                            style={{ textAlign: "center" }}
                                        >
                                            {role}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {matrix.allPermissions.map((perm) => (
                                    <tr key={perm}>
                                        <td>
                                            <strong>{perm}</strong>
                                            <div
                                                style={{
                                                    fontSize: 12,
                                                    color: "var(--muted)"
                                                }}
                                            >
                                                {matrix.descriptions[perm]}
                                            </div>
                                        </td>
                                        {ROLES.map((role) => {
                                            const checked = (
                                                draft[role] ?? []
                                            ).includes(perm);
                                            return (
                                                <td
                                                    key={role}
                                                    style={{
                                                        textAlign: "center"
                                                    }}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        disabled={
                                                            savingRole ===
                                                                role ||
                                                            resetting
                                                        }
                                                        onChange={() =>
                                                            togglePermission(
                                                                role,
                                                                perm
                                                            )
                                                        }
                                                    />
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                                <tr>
                                    <td>
                                        <strong>Save Role Changes</strong>
                                    </td>
                                    {ROLES.map((role) => (
                                        <td
                                            key={role}
                                            style={{ textAlign: "center" }}
                                        >
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                disabled={
                                                    savingRole !== null ||
                                                    resetting
                                                }
                                                onClick={() =>
                                                    handleSaveRole(role)
                                                }
                                            >
                                                {savingRole === role
                                                    ? "Saving..."
                                                    : "Save"}
                                            </button>
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PermissionsPage;
