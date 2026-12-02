import { EventEmitter } from "events";
import { Response } from "express";
import { RealtimeEvent, RealtimeEventType } from "./notification.types";

class NotificationBus extends EventEmitter {
    private sequence = 0;

    emitRealtime(
        type: RealtimeEventType,
        payload: Record<string, unknown>
    ): RealtimeEvent {
        this.sequence += 1;
        const event: RealtimeEvent = {
            id: `${Date.now()}-${this.sequence}`,
            type,
            timestamp: new Date().toISOString(),
            payload
        };

        this.emit("realtime", event);
        return event;
    }
}

export const notificationBus = new NotificationBus();
notificationBus.setMaxListeners(200);

export const registerSseClient = (res: Response): (() => void) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const writeEvent = (event: RealtimeEvent) => {
        res.write(`id: ${event.id}\n`);
        res.write(`event: ${event.type}\n`);
        res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    writeEvent({
        id: `${Date.now()}-0`,
        type: "CONNECTED",
        timestamp: new Date().toISOString(),
        payload: { message: "Subscribed to real-time theatre schedule updates" }
    });

    const onEvent = (event: RealtimeEvent) => {
        writeEvent(event);
    };

    notificationBus.on("realtime", onEvent);

    const heartbeat = setInterval(() => {
        res.write(": keepalive\n\n");
    }, 25_000);

    return () => {
        clearInterval(heartbeat);
        notificationBus.off("realtime", onEvent);
    };
};
