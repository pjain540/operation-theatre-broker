import { Request, Response, NextFunction } from "express";
import { listAuditEvents, verifyAuditChain } from "./audit.service";

export const verifyAudit = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const from = req.query.from ? Number(req.query.from) : undefined;
        const to = req.query.to ? Number(req.query.to) : undefined;

        const result = await verifyAuditChain(from, to);

        res.status(result.valid ? 200 : 409).json({
            success: result.valid,
            data: result
        });
    } catch (error) {
        next(error);
    }
};

export const getAuditEvents = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const limit = req.query.limit ? Math.min(Number(req.query.limit), 500) : 100;
        const bookingId =
            typeof req.query.bookingId === "string" ? req.query.bookingId : undefined;

        const events = await listAuditEvents(limit, bookingId);
        res.status(200).json({
            success: true,
            data: events
        });
    } catch (error) {
        next(error);
    }
};
