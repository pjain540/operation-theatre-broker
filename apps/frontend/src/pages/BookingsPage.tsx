import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookingStatus, Priority } from "@ot-broker/scheduling-rules";
import {
    apiCancelBooking,
    apiFetchBookings,
    apiFetchResources
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";

const STATUS_TABS: Array<"ALL" | BookingStatus> = [
    "ALL",
    "CONFIRMED",
    "HELD",
    "CANCELLED",
    "EXPIRED",
    "NEEDS_MANUAL_ACTION"
];

const BookingsPage: React.FC = () => {
    const { token, user, hospitalTimeZone } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();

    const [statusTab, setStatusTab] = useState<"ALL" | BookingStatus>("ALL");
    const [priorityFilter, setPriorityFilter] = useState<"ALL" | Priority>(
        "ALL"
    );
    const [search, setSearch] = useState("");
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const bookingsQuery = useQuery({
        queryKey: ["bookings"],
        queryFn: () => apiFetchBookings(token!),
        enabled: Boolean(token)
    });

    const resourcesQuery = useQuery({
        queryKey: ["resources"],
        queryFn: () => apiFetchResources(token!),
        enabled: Boolean(token)
    });

    const resourceNameMap = useMemo(() => {
        const m = new Map<string, string>();
        for (const r of resourcesQuery.data ?? []) {
            m.set(r._id, r.name);
        }
        return m;
    }, [resourcesQuery.data]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (bookingsQuery.data ?? []).filter((b) => {
            if (statusTab !== "ALL" && b.status !== statusTab) return false;
            if (priorityFilter !== "ALL" && b.priority !== priorityFilter)
                return false;
            if (
                q &&
                !b.patientReference.toLowerCase().includes(q) &&
                !b.surgeryName.toLowerCase().includes(q)
            ) {
                return false;
            }
            return true;
        });
    }, [bookingsQuery.data, statusTab, priorityFilter, search]);

    const fmt = (iso: string) =>
        new Intl.DateTimeFormat("en-GB", {
            timeZone: hospitalTimeZone,
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }).format(new Date(iso));

    const canWrite =
        user?.roles.includes("SCHEDULER") ||
        user?.roles.includes("EMERGENCY_COORDINATOR");

    const handleCancel = async (id: string, version: number) => {
        if (!token) return;
        setError(null);
        setCancellingId(id);
        try {
            await apiCancelBooking(token, id, version);
            toast.warn("Booking cancelled.");
            await queryClient.invalidateQueries({ queryKey: ["bookings"] });
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Cancel failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setCancellingId(null);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Bookings</h1>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <RefreshButton queryKeys={[["bookings"], ["resources"]]} />
                    {canWrite && (
                        <Link className="btn btn-primary" to="/bookings/new">
                            + New Booking
                        </Link>
                    )}
                </div>
            </div>

            <div className="page-content">
                <div className="card">
                    <div className="tabs">
                        {STATUS_TABS.map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                className={`tab-btn ${statusTab === tab ? "active" : ""}`}
                                onClick={() => setStatusTab(tab)}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>

                    <div
                        style={{
                            display: "flex",
                            gap: 12,
                            marginBottom: 16,
                            flexWrap: "wrap"
                        }}
                    >
                        <input
                            className="input"
                            style={{ maxWidth: 280 }}
                            placeholder="Search patient or surgery..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <select
                            className="select"
                            style={{ maxWidth: 180 }}
                            value={priorityFilter}
                            onChange={(e) =>
                                setPriorityFilter(
                                    e.target.value as "ALL" | Priority
                                )
                            }
                        >
                            <option value="ALL">All Priorities</option>
                            <option value="ELECTIVE">ELECTIVE</option>
                            <option value="URGENT">URGENT</option>
                            <option value="EMERGENCY">EMERGENCY</option>
                        </select>
                    </div>

                    {error && (
                        <div className="alert-banner" style={{ marginBottom: 12 }}>
                            {error}
                        </div>
                    )}

                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Patient</th>
                                <th>Surgery</th>
                                <th>Theatre</th>
                                <th>Time ({hospitalTimeZone})</th>
                                <th>Priority</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((b) => (
                                <tr key={b._id}>
                                    <td>
                                        <strong>{b.patientReference}</strong>
                                    </td>
                                    <td>{b.surgeryName}</td>
                                    <td>
                                        {resourceNameMap.get(b.theatreId) ??
                                            b.theatreId}
                                    </td>
                                    <td>
                                        {fmt(b.startTime)} – {fmt(b.endTime)}
                                    </td>
                                    <td>
                                        <span
                                            className={`pill pill-${b.priority}`}
                                        >
                                            {b.priority}
                                        </span>
                                    </td>
                                    <td>
                                        <span
                                            className={`pill pill-${b.status}`}
                                        >
                                            {b.status}
                                        </span>
                                    </td>
                                    <td>
                                        <div style={{ display: "flex", gap: 6 }}>
                                            {canWrite &&
                                                (b.status === "CONFIRMED" ||
                                                    b.status ===
                                                        "NEEDS_MANUAL_ACTION") && (
                                                    <>
                                                        <Link
                                                            className="btn"
                                                            to={`/bookings/${b._id}/edit`}
                                                        >
                                                            Edit
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            className="btn btn-danger"
                                                            disabled={
                                                                cancellingId ===
                                                                b._id
                                                            }
                                                            onClick={() =>
                                                                handleCancel(
                                                                    b._id,
                                                                    b.version
                                                                )
                                                            }
                                                        >
                                                            {cancellingId ===
                                                            b._id
                                                                ? "Cancelling..."
                                                                : "Cancel"}
                                                        </button>
                                                    </>
                                                )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filtered.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={7}
                                        style={{
                                            textAlign: "center",
                                            color: "var(--muted)",
                                            padding: 24
                                        }}
                                    >
                                        No bookings match the selected filters.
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

export default BookingsPage;
