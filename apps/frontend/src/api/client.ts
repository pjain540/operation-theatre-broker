import {
    AuditEventDto,
    AuditVerifyResult,
    AuthUser,
    BookingDto,
    DryRunResponse,
    Permission,
    ResourceDto,
    RolePermissionsMatrixDto,
    UserDto,
    UserRole
} from "../types/api";
import { Priority, ResourceRole } from "@ot-broker/scheduling-rules";

const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const API_BASE = `${API_ORIGIN}/api/v1`;

const buildHeaders = (
    token: string | null,
    extra?: Record<string, string>
): HeadersInit => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra
});

const formatErrorMessage = (rawMessage: unknown, status: number): string => {
    if (typeof rawMessage !== "string" || !rawMessage.trim()) {
        return `Request failed with status ${status}`;
    }

    try {
        const parsed = JSON.parse(rawMessage) as Array<{
            field?: string;
            message?: string;
        }>;
        if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed
                .map((item) =>
                    item.field
                        ? `${item.field.replace(/^body\./, "")}: ${item.message ?? "Invalid"}`
                        : (item.message ?? "Validation error")
                )
                .join("; ");
        }
    } catch {
        // Not JSON array, return raw message as-is.
    }

    return rawMessage;
};

const parseJson = async <T>(res: Response): Promise<T> => {
    let body: { message?: unknown } = {};
    try {
        body = (await res.json()) as { message?: unknown };
    } catch {
        if (!res.ok) {
            throw new Error(`Request failed with status ${res.status}`);
        }
    }
    if (!res.ok) {
        throw new Error(formatErrorMessage(body.message, res.status));
    }
    return body as T;
};

export const apiLogin = async (
    email: string,
    password: string
): Promise<{ token: string; user: AuthUser }> => {
    const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: buildHeaders(null),
        body: JSON.stringify({ email, password })
    });
    const parsed = await parseJson<{
        data: { token: string; user: AuthUser };
    }>(res);
    return parsed.data;
};

export const apiRegisterUser = async (payload: {
    name: string;
    email: string;
    password: string;
}): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: buildHeaders(null),
        body: JSON.stringify(payload)
    });
    return parseJson(res);
};

export const apiForgotPassword = async (
    email: string
): Promise<{ message: string; data?: { resetToken?: string } }> => {
    const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: buildHeaders(null),
        body: JSON.stringify({ email })
    });
    return parseJson(res);
};

export const apiResetPassword = async (
    token: string,
    newPassword: string
): Promise<{ message: string }> => {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: "POST",
        headers: buildHeaders(null),
        body: JSON.stringify({ token, newPassword })
    });
    return parseJson(res);
};

export const apiFetchUsers = async (token: string): Promise<UserDto[]> => {
    const res = await fetch(`${API_BASE}/auth/users`, {
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{ data: UserDto[] }>(res);
    return parsed.data;
};

export const apiUpdateUserRoles = async (
    token: string,
    userId: string,
    roles: UserRole[]
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/auth/users/${userId}/roles`, {
        method: "PATCH",
        headers: buildHeaders(token),
        body: JSON.stringify({ roles })
    });
    return parseJson(res);
};

export const apiUpdateUserStatus = async (
    token: string,
    userId: string,
    isActive: boolean
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/auth/users/${userId}/status`, {
        method: "PATCH",
        headers: buildHeaders(token),
        body: JSON.stringify({ isActive })
    });
    return parseJson(res);
};

export const apiUpdateUser = async (
    token: string,
    userId: string,
    payload: { name: string; email: string }
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/auth/users/${userId}`, {
        method: "PATCH",
        headers: buildHeaders(token),
        body: JSON.stringify(payload)
    });
    return parseJson(res);
};

export const apiDeleteUser = async (
    token: string,
    userId: string
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/auth/users/${userId}`, {
        method: "DELETE",
        headers: buildHeaders(token)
    });
    return parseJson(res);
};

export const apiFetchResources = async (
    token: string
): Promise<ResourceDto[]> => {
    const res = await fetch(`${API_BASE}/resources`, {
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{ data: ResourceDto[] }>(res);
    return parsed.data;
};

export const apiCreateResource = async (
    token: string,
    payload: {
        name: string;
        type: ResourceRole;
        turnoverBufferMinutes: number;
    }
): Promise<ResourceDto> => {
    const res = await fetch(`${API_BASE}/resources`, {
        method: "POST",
        headers: buildHeaders(token),
        body: JSON.stringify(payload)
    });
    const parsed = await parseJson<{ data: ResourceDto }>(res);
    return parsed.data;
};

export const apiUpdateResource = async (
    token: string,
    resourceId: string,
    payload: {
        name?: string;
        status?: "ACTIVE" | "INACTIVE" | "MAINTENANCE";
        turnoverBufferMinutes?: number;
    }
): Promise<ResourceDto> => {
    const res = await fetch(`${API_BASE}/resources/${resourceId}`, {
        method: "PATCH",
        headers: buildHeaders(token),
        body: JSON.stringify(payload)
    });
    const parsed = await parseJson<{ data: ResourceDto }>(res);
    return parsed.data;
};

export const apiFetchBookings = async (
    token: string
): Promise<BookingDto[]> => {
    const res = await fetch(`${API_BASE}/bookings`, {
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{ data: BookingDto[] }>(res);
    return parsed.data;
};

export interface BookingPayload {
    patientReference: string;
    surgeryName: string;
    theatreId: string;
    surgeonId: string;
    anaesthetistId: string;
    equipmentKitId: string;
    startTime: string;
    endTime: string;
    priority: Priority;
}

export const apiDryRunBooking = async (
    token: string,
    payload: BookingPayload
): Promise<DryRunResponse> => {
    const res = await fetch(`${API_BASE}/bookings?dryRun=true`, {
        method: "POST",
        headers: buildHeaders(token),
        body: JSON.stringify(payload)
    });
    const body = await res.json();
    if (!res.ok && !body.dryRun) {
        throw new Error(formatErrorMessage(body.message, res.status));
    }
    return body as DryRunResponse;
};

export const apiCreateBooking = async (
    token: string,
    payload: BookingPayload,
    idempotencyKey: string
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/bookings`, {
        method: "POST",
        headers: buildHeaders(token, { "Idempotency-Key": idempotencyKey }),
        body: JSON.stringify(payload)
    });
    return parseJson(res);
};

export const apiCreateHold = async (
    token: string,
    payload: BookingPayload,
    idempotencyKey: string
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/holds`, {
        method: "POST",
        headers: buildHeaders(token, { "Idempotency-Key": idempotencyKey }),
        body: JSON.stringify(payload)
    });
    return parseJson(res);
};

export const apiConfirmHold = async (
    token: string,
    holdId: string,
    version: number
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/holds/${holdId}/confirm`, {
        method: "POST",
        headers: buildHeaders(token),
        body: JSON.stringify({ version })
    });
    return parseJson(res);
};

export const apiRescheduleBooking = async (
    token: string,
    bookingId: string,
    startTime: string,
    endTime: string,
    version: number,
    dryRun = false,
    details?: Partial<BookingPayload>
): Promise<DryRunResponse | unknown> => {
    const res = await fetch(
        `${API_BASE}/bookings/${bookingId}${dryRun ? "?dryRun=true" : ""}`,
        {
            method: "PATCH",
            headers: buildHeaders(token),
            body: JSON.stringify({ ...details, startTime, endTime, version })
        }
    );
    if (dryRun) {
        const body = await res.json();
        if (!res.ok && !body.dryRun) {
            throw new Error(formatErrorMessage(body.message, res.status));
        }
        return body as DryRunResponse;
    }
    return parseJson(res);
};

export const apiCancelBooking = async (
    token: string,
    bookingId: string,
    version: number
): Promise<unknown> => {
    const res = await fetch(`${API_BASE}/bookings/${bookingId}/cancel`, {
        method: "POST",
        headers: buildHeaders(token),
        body: JSON.stringify({ version })
    });
    return parseJson(res);
};

export const apiVerifyAudit = async (
    token: string,
    from?: number,
    to?: number
): Promise<AuditVerifyResult> => {
    const params = new URLSearchParams();
    if (from !== undefined) params.set("from", String(from));
    if (to !== undefined) params.set("to", String(to));
    const qs = params.toString();

    const res = await fetch(
        `${API_BASE}/audit/verify${qs ? `?${qs}` : ""}`,
        {
            headers: buildHeaders(token)
        }
    );
    const body = await res.json();
    return body.data as AuditVerifyResult;
};

export const apiFetchAuditEvents = async (
    token: string,
    limit = 100
): Promise<AuditEventDto[]> => {
    const res = await fetch(`${API_BASE}/audit?limit=${limit}`, {
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{ data: AuditEventDto[] }>(res);
    return parsed.data;
};

export const apiFetchMyPermissions = async (
    token: string
): Promise<Permission[]> => {
    const res = await fetch(`${API_BASE}/permissions/me`, {
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{ data: { permissions: Permission[] } }>(
        res
    );
    return parsed.data.permissions;
};

export const apiFetchAllPermissions = async (
    token: string
): Promise<RolePermissionsMatrixDto> => {
    const res = await fetch(`${API_BASE}/permissions`, {
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{ data: RolePermissionsMatrixDto }>(res);
    return parsed.data;
};

export const apiUpdateRolePermissions = async (
    token: string,
    role: UserRole,
    permissions: Permission[]
): Promise<{ role: UserRole; permissions: Permission[] }> => {
    const res = await fetch(`${API_BASE}/permissions/${role}`, {
        method: "PATCH",
        headers: buildHeaders(token),
        body: JSON.stringify({ permissions })
    });
    const parsed = await parseJson<{
        data: { role: UserRole; permissions: Permission[] };
    }>(res);
    return parsed.data;
};

export const apiResetRolePermissions = async (
    token: string
): Promise<Record<UserRole, Permission[]>> => {
    const res = await fetch(`${API_BASE}/permissions/reset`, {
        method: "POST",
        headers: buildHeaders(token)
    });
    const parsed = await parseJson<{
        data: { rolePermissions: Record<UserRole, Permission[]> };
    }>(res);
    return parsed.data.rolePermissions;
};
