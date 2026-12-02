import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiConfirmHold, apiFetchBookings } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";

type HoldFilter = "ALL" | "HELD" | "EXPIRED" | "CONFIRMED";

const HoldsPage: React.FC = () => {
    const { token, user, hospitalTimeZone } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();

    const [filter, setFilter] = useState<HoldFilter>("ALL");
    const [confirmingId, setConfirmingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const bookingsQuery = useQuery({
        queryKey: ["bookings"],
        queryFn: () => apiFetchBookings(token!),
        enabled: Boolean(token)
    });

    const holds = useMemo(() => {
        const list = (bookingsQuery.data ?? []).filter(
            (b) =>
                b.status === "HELD" ||
                b.status === "EXPIRED" ||
                b.status === "CONFIRMED"
        );
        if (filter === "ALL") return list;
        return list.filter((b) => b.status === filter);
    }, [bookingsQuery.data, filter]);

    const fmt = (iso?: string) =>
        iso
            ? new Intl.DateTimeFormat("en-GB", {
                  timeZone: hospitalTimeZone,
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false
              }).format(new Date(iso))
            : "—";

    const canWrite =
        user?.roles.includes("SCHEDULER") ||
        user?.roles.includes("EMERGENCY_COORDINATOR");

    const handleConfirm = async (id: string, version: number) => {
        if (!token) return;
        setError(null);
        setConfirmingId(id);
        try {
            await apiConfirmHold(token, id, version);
            toast.success("Hold confirmed into booking.");
            await queryClient.invalidateQueries({ queryKey: ["bookings"] });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Hold confirmation failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setConfirmingId(null);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Holds Management</h1>
                <RefreshButton queryKeys={[["bookings"]]} />
            </div>

            <div className="page-content">
                {error && <div className="alert-banner">{error}</div>}

                <div className="card">
                    <div className="tabs">
                        {(["ALL", "HELD", "EXPIRED", "CONFIRMED"] as HoldFilter[]).map(
                            (tab) => (
                                <button
                                    key={tab}
                                    type="button"
                                    className={`tab-btn ${filter === tab ? "active" : ""}`}
                                    onClick={() => setFilter(tab)}
                                >
                                    {tab}
                                </button>
                            )
                        )}
                    </div>

                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Patient</th>
                                <th>Surgery</th>
                                <th>Slot ({hospitalTimeZone})</th>
                                <th>Hold Expires At</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {holds.map((h) => (
                                <tr key={h._id}>
                                    <td>
                                        <strong>{h.patientReference}</strong>
                                    </td>
                                    <td>{h.surgeryName}</td>
                                    <td>
                                        {fmt(h.startTime)} – {fmt(h.endTime)}
                                    </td>
                                    <td>{fmt(h.holdExpiresAt)}</td>
                                    <td>
                                        <span
                                            className={`pill pill-${h.status}`}
                                        >
                                            {h.status}
                                        </span>
                                    </td>
                                    <td>
                                        {canWrite && h.status === "HELD" && (
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                disabled={
                                                    confirmingId === h._id
                                                }
                                                onClick={() =>
                                                    handleConfirm(
                                                        h._id,
                                                        h.version
                                                    )
                                                }
                                            >
                                                {confirmingId === h._id
                                                    ? "Confirming..."
                                                    : "Confirm Hold"}
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {holds.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={6}
                                        style={{
                                            textAlign: "center",
                                            color: "var(--muted)",
                                            padding: 24
                                        }}
                                    >
                                        No holds found.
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

export default HoldsPage;
