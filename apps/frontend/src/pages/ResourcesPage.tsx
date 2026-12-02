import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ResourceRole } from "@ot-broker/scheduling-rules";
import {
    apiCreateResource,
    apiFetchResources,
    apiUpdateResource
} from "../api/client";
import { useAuth } from "../context/AuthContext";

const RESOURCE_TABS: Array<"ALL" | ResourceRole> = [
    "ALL",
    "THEATRE",
    "SURGEON",
    "ANAESTHETIST",
    "EQUIPMENT_KIT"
];

const ResourcesPage: React.FC = () => {
    const { token, user } = useAuth();
    const queryClient = useQueryClient();

    const [activeTab, setActiveTab] = useState<"ALL" | ResourceRole>("ALL");
    const [showAdd, setShowAdd] = useState(false);
    const [name, setName] = useState("");
    const [type, setType] = useState<ResourceRole>("THEATRE");
    const [buffer, setBuffer] = useState(20);
    const [error, setError] = useState<string | null>(null);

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
        user?.roles.includes("SCHEDULER") ||
        user?.roles.includes("EMERGENCY_COORDINATOR");

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!token) return;
        setError(null);
        try {
            await apiCreateResource(token, {
                name,
                type,
                turnoverBufferMinutes: buffer
            });
            setName("");
            setShowAdd(false);
            await queryClient.invalidateQueries({ queryKey: ["resources"] });
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Failed to create resource"
            );
        }
    };

    const handleToggleStatus = async (
        id: string,
        currentStatus: "ACTIVE" | "INACTIVE" | "MAINTENANCE"
    ) => {
        if (!token) return;
        const nextStatus =
            currentStatus === "ACTIVE"
                ? "MAINTENANCE"
                : currentStatus === "MAINTENANCE"
                  ? "INACTIVE"
                  : "ACTIVE";
        try {
            await apiUpdateResource(token, id, { status: nextStatus });
            await queryClient.invalidateQueries({ queryKey: ["resources"] });
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Failed to update resource"
            );
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Resources Management</h1>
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
                                onChange={(e) =>
                                    setBuffer(Number(e.target.value))
                                }
                            />
                        </div>
                        <button type="submit" className="btn btn-primary">
                            Save Resource
                        </button>
                    </form>
                )}

                {error && <div className="alert-banner">{error}</div>}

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
                                <th>Actions</th>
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
                                            <button
                                                type="button"
                                                className="btn"
                                                onClick={() =>
                                                    handleToggleStatus(
                                                        r._id,
                                                        r.status
                                                    )
                                                }
                                            >
                                                Cycle Status
                                            </button>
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
