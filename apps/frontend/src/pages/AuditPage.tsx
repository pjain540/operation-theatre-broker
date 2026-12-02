import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetchAuditEvents, apiVerifyAudit } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RefreshButton } from "../components/RefreshButton";
import { AuditVerifyResult } from "../types/api";

const AuditPage: React.FC = () => {
    const { token, hospitalTimeZone } = useAuth();
    const toast = useToast();
    const [fromSeq, setFromSeq] = useState("");
    const [toSeq, setToSeq] = useState("");
    const [result, setResult] = useState<AuditVerifyResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const eventsQuery = useQuery({
        queryKey: ["auditEvents"],
        queryFn: () => apiFetchAuditEvents(token!, 100),
        enabled: Boolean(token)
    });

    const handleVerify = async () => {
        if (!token) return;
        setLoading(true);
        setError(null);
        try {
            const res = await apiVerifyAudit(
                token,
                fromSeq ? Number(fromSeq) : undefined,
                toSeq ? Number(toSeq) : undefined
            );
            setResult(res);
            if (res.valid) {
                toast.success(
                    `Audit chain valid (${res.checkedCount} events verified).`
                );
            } else {
                toast.error(
                    `Chain invalid at sequence #${res.firstInvalidSequence}: ${res.reason}`
                );
            }
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Verification failed";
            setError(msg);
            toast.error(msg);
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

                    {error && <div className="alert-banner">{error}</div>}

                    {result && (
                        <div
                            style={{
                                padding: 14,
                                borderRadius: 8,
                                background: result.valid
                                    ? "#dcfce7"
                                    : "#fee2e2",
                                color: result.valid ? "#166534" : "#991b1b",
                                border: `1px solid ${
                                    result.valid ? "#22c55e" : "#ef4444"
                                }`
                            }}
                        >
                            <strong>
                                {result.valid
                                    ? "CHAIN VALID"
                                    : `TAMPER / GAP DETECTED AT SEQUENCE #${result.firstInvalidSequence}`}
                            </strong>
                            <div style={{ fontSize: 13, marginTop: 4 }}>
                                Events Checked: {result.checkedCount}
                                {result.reason && (
                                    <div>Reason: {result.reason}</div>
                                )}
                            </div>
                        </div>
                    )}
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
