import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetchAuditEvents, apiVerifyAudit } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";

const AuditPage: React.FC = () => {
    const { token, hospitalTimeZone } = useAuth();
    const toast = useToast();
    const [fromSeq, setFromSeq] = useState("");
    const [toSeq, setToSeq] = useState("");
    const [loading, setLoading] = useState(false);

    const eventsQuery = useQuery({
        queryKey: ["auditEvents"],
        queryFn: () => apiFetchAuditEvents(token!, 100),
        enabled: Boolean(token)
    });

    const handleVerify = async () => {
        if (!token) return;
        setLoading(true);
        try {
            const res = await apiVerifyAudit(
                token,
                fromSeq ? Number(fromSeq) : undefined,
                toSeq ? Number(toSeq) : undefined
            );
            if (res.valid) {
                toast.success(
                    `CHAIN VALID — Events Checked: ${res.checkedCount}`
                );
            } else {
                toast.error(
                    `TAMPER / GAP DETECTED AT SEQUENCE #${res.firstInvalidSequence}: ${res.reason}`
                );
            }
        } catch (err) {
            toast.error(
                err instanceof Error ? err.message : "Verification failed"
            );
        } finally {
            setLoading(false);
        }
    };

    const fmt = (iso: string) =>
        new Intl.DateTimeFormat("en-GB", {
            timeZone: hospitalTimeZone,
            dateStyle: "short",
            timeStyle: "medium",
            hour12: false
        }).format(new Date(iso));

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Audit Logs &amp; Chain Integrity</h1>
                <RefreshButton queryKeys={[["auditEvents"]]} />
            </div>

            <div className="page-content">
                <div className="card" style={{ marginBottom: 20 }}>
                    <h3 style={{ marginTop: 0 }}>
                        Hash-Chained Audit Verification
                    </h3>
                    <p style={{ color: "var(--muted)", fontSize: 13 }}>
                        Walks the SHA-256 hash chain and detects any tampered
                        payload or missing sequence number.
                    </p>
                    <div
                        style={{
                            display: "flex",
                            gap: 10,
                            marginBottom: 14,
                            flexWrap: "wrap"
                        }}
                    >
                        <input
                            className="input"
                            style={{ maxWidth: 200 }}
                            type="number"
                            min={1}
                            placeholder="From sequence"
                            value={fromSeq}
                            onChange={(e) => setFromSeq(e.target.value)}
                        />
                        <input
                            className="input"
                            style={{ maxWidth: 200 }}
                            type="number"
                            min={1}
                            placeholder="To sequence"
                            value={toSeq}
                            onChange={(e) => setToSeq(e.target.value)}
                        />
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={loading}
                            onClick={handleVerify}
                        >
                            {loading ? "Verifying..." : "Verify Chain"}
                        </button>
                    </div>
                </div>

                <div className="card">
                    <h3 style={{ marginTop: 0 }}>Recent Audit Events</h3>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Seq</th>
                                <th>Event</th>
                                <th>Booking ID</th>
                                <th>Actor ID</th>
                                <th>Timestamp</th>
                                <th>SHA-256 Hash</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(eventsQuery.data ?? []).map((ev) => (
                                <tr key={ev._id}>
                                    <td>
                                        <strong>#{ev.sequence}</strong>
                                    </td>
                                    <td>
                                        <span className="pill pill-ELECTIVE">
                                            {ev.eventType}
                                        </span>
                                    </td>
                                    <td style={{ fontFamily: "monospace" }}>
                                        {ev.bookingId}
                                    </td>
                                    <td style={{ fontFamily: "monospace" }}>
                                        {ev.actorId}
                                    </td>
                                    <td>{fmt(ev.timestamp)}</td>
                                    <td style={{ fontFamily: "monospace" }}>
                                        {ev.hash.slice(0, 16)}…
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

export default AuditPage;
