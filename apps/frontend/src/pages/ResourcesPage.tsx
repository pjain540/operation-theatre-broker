import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ResourceRole } from "@ot-broker/scheduling-rules";
import {
    apiCreateResource,
    apiFetchResources,
    apiUpdateResource
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";

type ResourceStatus = "ACTIVE" | "INACTIVE" | "MAINTENANCE";

const RESOURCE_TABS: Array<"ALL" | ResourceRole> = [
    "ALL",
    "THEATRE",
    "SURGEON",
    "ANAESTHETIST",
    "EQUIPMENT_KIT"
];

const ResourcesPage: React.FC = () => {
    const { token, user } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();

    const [activeTab, setActiveTab] = useState<"ALL" | ResourceRole>("ALL");
    const [showAdd, setShowAdd] = useState(false);
    const [name, setName] = useState("");
    const [type, setType] = useState<ResourceRole>("THEATRE");
    const [buffer, setBuffer] = useState(20);
    const [isSaving, setIsSaving] = useState(false);
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const resourcesQuery = useQuery({
        queryKey: ["resources"],
        queryFn: () => apiFetchResources(token!),
        enabled: Boolean(token)
    });

    const filtered = useMemo(() => {
        const list = resourcesQuery.data ?? [];
        if (activeTab === "ALL") return list;
        return list.filter((r) => r.type === activeTab);
    }, [resourcesQuery.data, activeTab]);

    const canWrite =
        user?.isAdmin ||
        user?.roles.includes("SCHEDULER") ||
        user?.roles.includes("EMERGENCY_COORDINATOR");

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!token) return;
        setIsSaving(true);
        try {
            await apiCreateResource(token, {
                name,
                type,
                turnoverBufferMinutes: buffer
            });
            toast.success(`Resource "${name}" created.`);
            setName("");
            setShowAdd(false);
            await queryClient.invalidateQueries({ queryKey: ["resources"] });
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : "Failed to create resource"
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleStatusChange = async (
        id: string,
        nextStatus: ResourceStatus
    ) => {
        if (!token) return;
        setUpdatingId(id);
        try {
            await apiUpdateResource(token, id, { status: nextStatus });
            if (nextStatus === "ACTIVE") {
                toast.success(`Resource status updated to ${nextStatus}.`);
            } else {
                toast.warn(`Resource marked as ${nextStatus}.`);
            }
            await queryClient.invalidateQueries({ queryKey: ["resources"] });
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : "Failed to update resource"
            );
        } finally {
            setUpdatingId(null);
        }
    };

    return (
        <div>

            <div className="page-header">
                <h1 className="page-title">Resources Management</h1>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <RefreshButton queryKeys={[["resources"]]} />
                    {canWrite && (
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setShowAdd((v) => !v)}
                        >
                            {showAdd ? "Close" : "+ Add Resource"}
                        </button>
                    )}
                </div>
            </div>

            <div className="page-content">
                {showAdd && canWrite && (
                    <form
                        onSubmit={handleCreate}
                        className="card"
                        style={{
                            marginBottom: 16,
                            display: "flex",
                            gap: 10,
                            flexWrap: "wrap",
                            alignItems: "end"
                        }}
                    >
                        <div style={{ flex: "1 1 200px" }}>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Resource Name
                            </label>
                            <input
                                className="input"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Theatre 1"
                                disabled={isSaving}
                                required
                            />
                        </div>
                        <div style={{ flex: "1 1 160px" }}>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Type
                            </label>
                            <select
                                className="select"
                                value={type}
                                disabled={isSaving}
                                onChange={(e) =>
                                    setType(e.target.value as ResourceRole)
                                }
                            >
                                <option value="THEATRE">THEATRE</option>
                                <option value="SURGEON">SURGEON</option>
                                <option value="ANAESTHETIST">
                                    ANAESTHETIST
                                </option>
                                <option value="EQUIPMENT_KIT">
                                    EQUIPMENT_KIT
                                </option>
                            </select>
                        </div>
                        <div style={{ width: 150 }}>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Turnover Buffer (min)
                            </label>
                            <input
                                className="input"
                                type="number"
                                min={0}
                                value={buffer}
                                disabled={isSaving}
                                onChange={(e) =>
                                    setBuffer(Number(e.target.value))
                                }
                            />
                        </div>
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={isSaving}
                        >
                            {isSaving ? "Saving..." : "Save Resource"}
                        </button>
                    </form>
                )}

                <div className="card">
                    <div className="tabs">
                        {RESOURCE_TABS.map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                className={`tab-btn ${activeTab === tab ? "active" : ""}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>

                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Type</th>
                                <th>Status</th>
                                <th>Turnover Buffer</th>
                                <th>Change Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((r) => (
                                <tr key={r._id}>
                                    <td>
                                        <strong>{r.name}</strong>
                                    </td>
                                    <td>{r.type}</td>
                                    <td>
                                        <span
                                            className={`pill pill-${r.status}`}
                                        >
                                            {r.status}
                                        </span>
                                    </td>
                                    <td>{r.turnoverBufferMinutes} min</td>
                                    <td>
                                        {canWrite && (
                                            <select
                                                className="select"
                                                style={{ maxWidth: 170 }}
                                                value={r.status}
                                                disabled={updatingId === r._id}
                                                onChange={(e) =>
                                                    handleStatusChange(
                                                        r._id,
                                                        e.target
                                                            .value as ResourceStatus
                                                    )
                                                }
                                            >
                                                <option value="ACTIVE">
                                                    ACTIVE (Available)
                                                </option>
                                                <option value="MAINTENANCE">
                                                    MAINTENANCE
                                                </option>
                                                <option value="INACTIVE">
                                                    INACTIVE (Disabled)
                                                </option>
                                            </select>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {filtered.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={5}
                                        style={{
                                            textAlign: "center",
                                            color: "var(--muted)",
                                            padding: 24
                                        }}
                                    >
                                        No resources found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ResourcesPage;
