
import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";

import User from "../users/models/User.model";
import { UserRole } from "../users/user.types";
import { ApiError } from "../../utils/ApiError";
import logger from "../../utils/logger";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";



export const registerUser = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { name, email, password } = req.body;

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            throw new ApiError(409, "Email is already registered");
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            name,
            email,
            password: hashedPassword,
            roles: [UserRole.SCHEDULER]
        });

        logger.info("New user registered", {
            userId: user._id.toString()
        });

        res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: {
                id: user._id,
                name: user.name,
                email: user.email,
                roles: user.roles
            }
        });
    } catch (error) {
        next(error);
    }
};

export const loginUser = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email }).select("+password");

        if (!user) {
            throw new ApiError(401, "Invalid email or password");
        }

        if (!user.isActive) {
            throw new ApiError(403, "Your account is inactive");
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            throw new ApiError(401, "Invalid email or password");
        }

        const jwtSecret = process.env.JWT_SECRET;

        if (!jwtSecret) {
            throw new Error("JWT_SECRET is not configured");
        }

        const token = jwt.sign(
            {
                userId: user._id.toString(),
                roles: user.roles
            },
            jwtSecret,
            {
                expiresIn: "1d",
                issuer: "operating-theatre-broker"
            }
        );

        logger.info("User logged in", {
            userId: user._id.toString()
        });

        res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    roles: user.roles,
                    isAdmin: user.isAdmin
                }
            }
        });
    } catch (error) {
        next(error);
    }
};

export const assignUserRoles = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { userId } = req.params;
        const { roles } = req.body;

        if (!Types.ObjectId.isValid(userId as string)) {
            throw new ApiError(400, "Invalid user ID");
        }

        const user = await User.findByIdAndUpdate(
            userId,
            { $set: { roles } },
            { new: true, runValidators: true }
        );

        if (!user) {
            throw new ApiError(404, "User not found");
        }

        res.status(200).json({
            success: true,
            message: "User roles updated successfully",
            data: {
                id: user._id,
                name: user.name,
                roles: user.roles
            }
        });
    } catch (error) {
        next(error);
    }
};

export const listUsers = async (
    _req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const users = await User.find({})
            .select("name email roles isActive isAdmin createdAt")
            .sort({ createdAt: -1 })
            .lean();

        res.status(200).json({
            success: true,
            data: users
        });
    } catch (error) {
        next(error);
    }
};

export const updateUserStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { userId } = req.params;
        const { isActive } = req.body;

        if (!Types.ObjectId.isValid(userId as string)) {
            throw new ApiError(400, "Invalid user ID");
        }

        const user = await User.findByIdAndUpdate(
            userId,
            { $set: { isActive: Boolean(isActive) } },
            { new: true }
        );

        if (!user) {
            throw new ApiError(404, "User not found");
        }

        res.status(200).json({
            success: true,
            message: "User status updated",
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                roles: user.roles,
                isActive: user.isActive,
                isAdmin: user.isAdmin
            }
        });
    } catch (error) {
        next(error);
    }
};


