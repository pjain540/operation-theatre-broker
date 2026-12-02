import { Request, Response, NextFunction } from "express";
import Resource from "./models/Resource.model";
import { ApiError } from "../../utils/ApiError";

export const createResource = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { name, type, turnoverBufferMinutes } = req.body;

        const existingResource = await Resource.findOne({ name, type });

        if (existingResource) {
            throw new ApiError(
                409,
                "A resource with this name and type already exists"
            );
        }

        const resource = await Resource.create({
            name,
            type,
            turnoverBufferMinutes
        });

        res.status(201).json({
            success: true,
            message: "Resource created successfully",
            data: resource
        });
    } catch (error) {
        next(error);
    }
};

export const getResources = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { type, status } = req.query;

        const filter: Record<string, unknown> = {};

        if (type) filter.type = type;
        if (status) filter.status = status;

        const resources = await Resource.find(filter).sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: resources.length,
            data: resources
        });
    } catch (error) {
        next(error);
    }
};

export const updateResource = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { resourceId } = req.params;

        const resource = await Resource.findByIdAndUpdate(
            resourceId,
            { $set: req.body },
            { new: true, runValidators: true }
        );

        if (!resource) {
            throw new ApiError(404, "Resource not found");
        }

        res.status(200).json({
            success: true,
            message: "Resource updated successfully",
            data: resource
        });
    } catch (error) {
        next(error);
    }
};

export const getResourceById = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const resource = await Resource.findById(req.params.resourceId);

        if (!resource) {
            throw new ApiError(404, "Resource not found");
        }

        res.status(200).json({
            success: true,
            data: resource
        });
    } catch (error) {
        next(error);
    }
};