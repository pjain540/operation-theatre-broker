
import { z } from "zod";
import { UserRole } from "../users/user.types";

export const registerSchema = z.object({
    body: z.object({
        name: z.string().trim().min(3).max(50),

        email: z.string().trim().email().toLowerCase(),

        password: z.string()
            .min(8, "Password must contain at least 8 characters")
            .max(72, "Password is too long")
    }),

    params: z.object({}),
    query: z.object({})
});

export const loginSchema = z.object({
    body: z.object({
        email: z.string().trim().email().toLowerCase(),
        password: z.string().min(1, "Password is required")
    }),

    params: z.object({}),
    query: z.object({})
});

export const assignRolesSchema = z.object({
    body: z.object({
        roles: z.array(
            z.nativeEnum(UserRole)
        ).min(1)
    }),
    params: z.object({
        userId: z.string().min(1)
    }),
    query: z.object({})
});

export const forgotPasswordSchema = z.object({
    body: z.object({
        email: z.string().trim().email().toLowerCase()
    }),
    params: z.object({}),
    query: z.object({})
});

export const resetPasswordSchema = z.object({
    body: z.object({
        token: z.string().trim().min(10, "Reset token is required"),
        newPassword: z
            .string()
            .min(8, "Password must contain at least 8 characters")
            .max(72, "Password is too long")
    }),
    params: z.object({}),
    query: z.object({})
});
