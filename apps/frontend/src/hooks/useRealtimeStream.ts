import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export type ConnectionState = "CONNECTING" | "LIVE" | "RECONNECTING";

export const useRealtimeStream = (token: string | null): ConnectionState => {
    const queryClient = useQueryClient();
    const [status, setStatus] = useState<ConnectionState>("CONNECTING");

    useEffect(() => {
        if (!token) return;

        let es: EventSource | null = null;
        let retryTimeout: number | undefined;
        let retryAttempt = 0;
        let disposed = false;

        const apiOrigin = (import.meta.env.VITE_API_URL ?? "").replace(
            /\/$/,
            ""
        );

        const connect = () => {
            if (disposed) return;
            setStatus(retryAttempt === 0 ? "CONNECTING" : "RECONNECTING");

            es = new EventSource(
                `${apiOrigin}/api/v1/events/stream?token=${encodeURIComponent(token)}`
            );

            es.addEventListener("CONNECTED", () => {
                const wasReconnect = retryAttempt > 0;
                retryAttempt = 0;
                setStatus("LIVE");
                if (wasReconnect) {
                    // Resync full schedule state after dropped connection.
                    void queryClient.invalidateQueries({ queryKey: ["bookings"] });
                    void queryClient.invalidateQueries({ queryKey: ["resources"] });
                }
            });

            const eventTypes = [
                "BOOKING_CREATED",
                "HOLD_CREATED",
                "HOLD_CONFIRMED",
                "HOLD_EXPIRED",
                "BOOKING_RESCHEDULED",
                "BOOKING_BUMPED",
                "BOOKING_CANCELLED",
                "MANUAL_ACTION_REQUIRED"
            ];

            for (const type of eventTypes) {
                es.addEventListener(type, () => {
                    void queryClient.invalidateQueries({ queryKey: ["bookings"] });
                });
            }

            es.onerror = () => {
                es?.close();
                if (disposed) return;
                setStatus("RECONNECTING");
                const delayMs = Math.min(1000 * 2 ** retryAttempt, 15000);
                retryAttempt += 1;
                retryTimeout = window.setTimeout(connect, delayMs);
            };
        };

        connect();

        return () => {
            disposed = true;
            if (retryTimeout !== undefined) {
                window.clearTimeout(retryTimeout);
            }
            es?.close();
        };
    }, [token, queryClient]);

    return status;
};
