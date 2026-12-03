
import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";

import User from "../users/models/User.model";
import { UserRole } from "../users/user.types";
import { getEffectivePermissions } from "../permissions/permission.service";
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

        const permissions = await getEffectivePermissions(
            user.roles,
            user.isAdmin
        );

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
                    isAdmin: user.isAdmin,
                    permissions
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

        const existing = await User.findById(userId);
        if (!existing) {
            throw new ApiError(404, "User not found");
        }
        if (existing.isAdmin && !Boolean(isActive)) {
            throw new ApiError(400, "Admin accounts cannot be deactivated");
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

export const updateUser = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { userId } = req.params;
        const { name, email } = req.body;

        if (!Types.ObjectId.isValid(userId as string)) {
            throw new ApiError(400, "Invalid user ID");
        }

        const updates: Record<string, unknown> = {};
        if (typeof name === "string" && name.trim().length >= 2) {
            updates.name = name.trim();
        }
        if (typeof email === "string" && email.trim().length > 0) {
            const normalizedEmail = email.trim().toLowerCase();
            const dup = await User.findOne({
                email: normalizedEmail,
                _id: { $ne: userId }
            });
            if (dup) {
                throw new ApiError(409, "Email is already in use");
            }
            updates.email = normalizedEmail;
        }

        if (Object.keys(updates).length === 0) {
            throw new ApiError(400, "No valid fields provided to update");
        }

        const user = await User.findByIdAndUpdate(
            userId,
            { $set: updates },
            { new: true }
        );

        if (!user) {
            throw new ApiError(404, "User not found");
        }

        res.status(200).json({
            success: true,
            message: "User updated successfully",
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

export const deleteUser = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { userId } = req.params;

        if (!Types.ObjectId.isValid(userId as string)) {
            throw new ApiError(400, "Invalid user ID");
        }

        const existing = await User.findById(userId);
        if (!existing) {
            throw new ApiError(404, "User not found");
        }
        if (existing.isAdmin) {
            throw new ApiError(400, "Admin accounts cannot be deleted");
        }

        await User.deleteOne({ _id: existing._id });

        res.status(200).json({
            success: true,
            message: "User deleted successfully"
        });
    } catch (error) {
        next(error);
    }
};

export const forgotPassword = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email });

        if (!user || !user.isActive) {
            // Return generic 200 to prevent account enumeration.
            res.status(200).json({
                success: true,
                message:
                    "If an active account exists for that email, a reset token has been generated."
            });
            return;
        }

        const rawToken = crypto.randomBytes(24).toString("hex");
        const tokenHash = crypto
            .createHash("sha256")
            .update(rawToken, "utf8")
            .digest("hex");

        user.resetPasswordTokenHash = tokenHash;
        user.resetPasswordExpiresAt = new Date(Date.now() + 15 * 60_000);
        await user.save();

        logger.info("Password reset token generated", {
            userId: user._id.toString()
        });

        res.status(200).json({
            success: true,
            message: "Reset token generated (valid for 15 minutes).",
            data: {
                resetToken: rawToken
            }
        });
    } catch (error) {
        next(error);
    }
};

export const resetPassword = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { token, newPassword } = req.body;
        const tokenHash = crypto
            .createHash("sha256")
            .update(String(token), "utf8")
            .digest("hex");

        const user = await User.findOne({
            resetPasswordTokenHash: tokenHash,
            resetPasswordExpiresAt: { $gt: new Date() }
        }).select("+resetPasswordTokenHash +resetPasswordExpiresAt");

        if (!user) {
            throw new ApiError(400, "Invalid or expired password reset token");
        }

        user.password = await bcrypt.hash(newPassword, 12);
        user.resetPasswordTokenHash = undefined;
        user.resetPasswordExpiresAt = undefined;
        await user.save();

        logger.info("Password reset completed", {
            userId: user._id.toString()
        });

        res.status(200).json({
            success: true,
            message: "Password has been reset successfully. You can now sign in."
        });
    } catch (error) {
        next(error);
    }
};


