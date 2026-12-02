import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Priority } from "@ot-broker/scheduling-rules";
import {
    apiCreateBooking,
    apiCreateHold,
    apiDryRunBooking,
    apiFetchBookings,
    apiFetchResources,
    apiRescheduleBooking,
    BookingPayload
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { WhatIfPanel } from "../components/WhatIfPanel";
import { RefreshButton } from "../components/RefreshButton";
import { DryRunResponse } from "../types/api";

const BookingFormPage: React.FC = () => {
    const { id } = useParams<{ id?: string }>();
    const isEdit = Boolean(id);
    const navigate = useNavigate();
    const { token, user, hospitalTimeZone } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();

    const resourcesQuery = useQuery({
        queryKey: ["resources"],
        queryFn: () => apiFetchResources(token!),
        enabled: Boolean(token)
    });

    const bookingsQuery = useQuery({
        queryKey: ["bookings"],
        queryFn: () => apiFetchBookings(token!),
        enabled: Boolean(token) && isEdit
    });

    const resources = resourcesQuery.data ?? [];
    const existingBooking = useMemo(
        () => bookingsQuery.data?.find((b) => b._id === id),
        [bookingsQuery.data, id]
    );

    const [patientReference, setPatientReference] = useState("PAT-1001");
    const [surgeryName, setSurgeryName] = useState("Cardiac Surgery");
    const [theatreId, setTheatreId] = useState("");
    const [surgeonId, setSurgeonId] = useState("");
    const [anaesthetistId, setAnaesthetistId] = useState("");
    const [equipmentKitId, setEquipmentKitId] = useState("");
    const [startLocal, setStartLocal] = useState(() =>
        new Date(Date.now() + 3600_000).toISOString().slice(0, 16)
    );
    const [durationMin, setDurationMin] = useState(90);
    const [priority, setPriority] = useState<Priority>("ELECTIVE");
    const [preview, setPreview] = useState<DryRunResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pendingAction, setPendingAction] = useState<
        "dryRun" | "hold" | "commit" | null
    >(null);
    const submitting = pendingAction !== null;

    useEffect(() => {
        if (!existingBooking) return;
        setPatientReference(existingBooking.patientReference);
        setSurgeryName(existingBooking.surgeryName);
        setTheatreId(existingBooking.theatreId);
        setSurgeonId(existingBooking.surgeonId);
        setAnaesthetistId(existingBooking.anaesthetistId);
        setEquipmentKitId(existingBooking.equipmentKitId);
        setPriority(existingBooking.priority);
        const startMs = new Date(existingBooking.startTime).getTime();
        const endMs = new Date(existingBooking.endTime).getTime();
        setStartLocal(new Date(startMs).toISOString().slice(0, 16));
        setDurationMin(Math.max(15, Math.round((endMs - startMs) / 60_000)));
    }, [existingBooking]);

    const buildPayload = (): BookingPayload | null => {
        const tId =
            theatreId || resources.find((r) => r.type === "THEATRE")?._id || "";
        const sId =
            surgeonId || resources.find((r) => r.type === "SURGEON")?._id || "";
        const aId =
            anaesthetistId ||
            resources.find((r) => r.type === "ANAESTHETIST")?._id ||
            "";
        const eId =
            equipmentKitId ||
            resources.find((r) => r.type === "EQUIPMENT_KIT")?._id ||
            "";

        if (!tId || !sId || !aId || !eId) {
            setError("All 4 resource types are required.");
            return null;
        }

        const startDate = new Date(startLocal);
        const endDate = new Date(startDate.getTime() + durationMin * 60_000);

        return {
            patientReference,
            surgeryName,
            theatreId: tId,
            surgeonId: sId,
            anaesthetistId: aId,
            equipmentKitId: eId,
            startTime: startDate.toISOString(),
            endTime: endDate.toISOString(),
            priority
        };
    };

    const handleDryRun = async () => {
        if (!token) return;
        setError(null);
        const payload = buildPayload();
        if (!payload) return;

        setPendingAction("dryRun");
        try {
            if (isEdit && existingBooking) {
                const res = (await apiRescheduleBooking(
                    token,
                    existingBooking._id,
                    payload.startTime,
                    payload.endTime,
                    existingBooking.version,
                    true,
                    payload
                )) as DryRunResponse;
                setPreview(res);
                if (!res.data.allowed) {
                    toast.warn(res.data.reason ?? "Slot is blocked");
                } else {
                    toast.info("Dry-run preview ready (nothing saved).");
                }
            } else {
                const res = await apiDryRunBooking(token, payload);
                setPreview(res);
                if (!res.data.allowed) {
                    toast.warn(res.data.reason ?? "Slot is blocked");
                } else {
                    toast.info("Dry-run preview ready (nothing saved).");
                }
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Dry-run failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setPendingAction(null);
        }
    };

    const handleCommit = async () => {
        if (!token) return;
        setError(null);
        const payload = buildPayload();
        if (!payload) return;

        setPendingAction("commit");
        try {
            if (isEdit && existingBooking) {
                await apiRescheduleBooking(
                    token,
                    existingBooking._id,
                    payload.startTime,
                    payload.endTime,
                    existingBooking.version,
                    false,
                    payload
                );
                toast.success("Booking updated successfully.");
            } else {
                await apiCreateBooking(
                    token,
                    payload,
                    `book-${crypto.randomUUID()}`
                );
                toast.success("Booking confirmed.");
            }
            await queryClient.invalidateQueries({ queryKey: ["bookings"] });
            navigate("/bookings");
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Save failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setPendingAction(null);
        }
    };

    const handleCreateHold = async () => {
        if (!token) return;
        setError(null);
        const payload = buildPayload();
        if (!payload) return;

        setPendingAction("hold");
        try {
            await apiCreateHold(token, payload, `hold-${crypto.randomUUID()}`);
            toast.success("10-minute soft hold created.");
            await queryClient.invalidateQueries({ queryKey: ["bookings"] });
            navigate("/holds");
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Hold failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setPendingAction(null);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">
                    {isEdit ? "Edit / Reschedule Booking" : "New Booking"}
                </h1>
                <RefreshButton queryKeys={[["resources"], ["bookings"]]} />
            </div>

            <div className="page-content">
                <div className="card" style={{ marginBottom: 20 }}>
                    <h3 style={{ marginTop: 0 }}>1. Select Resources</h3>
                    <div className="resource-cards-grid">
                        <div className="resource-select-card">
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Theatre
                            </label>
                            <select
                                className="select"
                                style={{ marginTop: 6 }}
                                disabled={false}
                                value={theatreId}
                                onChange={(e) => setTheatreId(e.target.value)}
                            >
                                <option value="">Select Theatre</option>
                                {resources
                                    .filter((r) => r.type === "THEATRE")
                                    .map((r) => (
                                        <option key={r._id} value={r._id}>
                                            {r.name} ({r.turnoverBufferMinutes}m)
                                        </option>
                                    ))}
                            </select>
                        </div>

                        <div className="resource-select-card">
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Lead Surgeon
                            </label>
                            <select
                                className="select"
                                style={{ marginTop: 6 }}
                                disabled={false}
                                value={surgeonId}
                                onChange={(e) => setSurgeonId(e.target.value)}
                            >
                                <option value="">Select Surgeon</option>
                                {resources
                                    .filter((r) => r.type === "SURGEON")
                                    .map((r) => (
                                        <option key={r._id} value={r._id}>
                                            {r.name} ({r.turnoverBufferMinutes}m)
                                        </option>
                                    ))}
                            </select>
                        </div>

                        <div className="resource-select-card">
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Anaesthetist
                            </label>
                            <select
                                className="select"
                                style={{ marginTop: 6 }}
                                disabled={false}
                                value={anaesthetistId}
                                onChange={(e) =>
                                    setAnaesthetistId(e.target.value)
                                }
                            >
                                <option value="">Select Anaesthetist</option>
                                {resources
                                    .filter(
                                        (r) =>
                                            r.type === "ANAESTHETIST" ||
                                            r.type === "SURGEON"
                                    )
                                    .map((r) => (
                                        <option key={r._id} value={r._id}>
                                            {r.name} ({r.type})
                                        </option>
                                    ))}
                            </select>
                        </div>

                        <div className="resource-select-card">
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Equipment Kit
                            </label>
                            <select
                                className="select"
                                style={{ marginTop: 6 }}
                                disabled={false}
                                value={equipmentKitId}
                                onChange={(e) =>
                                    setEquipmentKitId(e.target.value)
                                }
                            >
                                <option value="">Select Kit</option>
                                {resources
                                    .filter((r) => r.type === "EQUIPMENT_KIT")
                                    .map((r) => (
                                        <option key={r._id} value={r._id}>
                                            {r.name} ({r.turnoverBufferMinutes}m)
                                        </option>
                                    ))}
                            </select>
                        </div>
                    </div>

                    <h3>2. Surgery Details &amp; Time</h3>
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns:
                                "repeat(auto-fit, minmax(200px, 1fr))",
                            gap: 12,
                            marginBottom: 16
                        }}
                    >
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Patient Reference
                            </label>
                            <input
                                className="input"
                                disabled={false}
                                value={patientReference}
                                onChange={(e) =>
                                    setPatientReference(e.target.value)
                                }
                            />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Surgery Name
                            </label>
                            <input
                                className="input"
                                disabled={false}
                                value={surgeryName}
                                onChange={(e) => setSurgeryName(e.target.value)}
                            />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Start Time
                            </label>
                            <input
                                className="input"
                                type="datetime-local"
                                value={startLocal}
                                onChange={(e) => setStartLocal(e.target.value)}
                            />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Duration (min)
                            </label>
                            <input
                                className="input"
                                type="number"
                                min={15}
                                step={15}
                                value={durationMin}
                                onChange={(e) =>
                                    setDurationMin(Number(e.target.value))
                                }
                            />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 600 }}>
                                Priority
                            </label>
                            <select
                                className="select"
                                disabled={false}
                                value={priority}
                                onChange={(e) =>
                                    setPriority(e.target.value as Priority)
                                }
                            >
                                <option value="ELECTIVE">ELECTIVE</option>
                                <option value="URGENT">URGENT</option>
                                {(user?.isAdmin ||
                                    user?.roles.includes(
                                        "EMERGENCY_COORDINATOR"
                                    )) && (
                                    <option value="EMERGENCY">EMERGENCY</option>
                                )}
                            </select>
                        </div>
                    </div>

                    {error && (
                        <div className="alert-banner" style={{ marginBottom: 12 }}>
                            {error}
                        </div>
                    )}

                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={submitting}
                            onClick={handleDryRun}
                        >
                            {pendingAction === "dryRun"
                                ? "Checking..."
                                : "Check Availability (Dry-Run)"}
                        </button>
                        {!isEdit && (
                            <button
                                type="button"
                                className="btn"
                                disabled={submitting}
                                onClick={handleCreateHold}
                            >
                                {pendingAction === "hold"
                                    ? "Creating Hold..."
                                    : "Create 10m Hold"}
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={submitting}
                            onClick={handleCommit}
                        >
                            {pendingAction === "commit"
                                ? "Saving..."
                                : isEdit
                                  ? "Save Reschedule"
                                  : "Confirm Booking"}
                        </button>
                    </div>
                </div>

                <WhatIfPanel
                    preview={preview}
                    timeZone={hospitalTimeZone}
                    isConfirming={submitting}
                    onConfirm={handleCommit}
                    onDiscard={() => setPreview(null)}
                />
            </div>
        </div>
    );
};

export default BookingFormPage;
