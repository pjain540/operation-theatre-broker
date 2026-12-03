import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState
} from "react";
import { apiFetchMyPermissions } from "../api/client";
import { AuthUser, Permission } from "../types/api";

interface AuthContextValue {
    token: string | null;
    user: AuthUser | null;
    hospitalTimeZone: string;
    setHospitalTimeZone: (tz: string) => void;
    hasPermission: (perm: Permission) => boolean;
    login: (token: string, user: AuthUser) => void;
    logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_TOKEN_KEY = "otb_token";
const STORAGE_USER_KEY = "otb_user";
const STORAGE_TZ_KEY = "otb_timezone";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
    children
}) => {
    const [token, setToken] = useState<string | null>(() =>
        localStorage.getItem(STORAGE_TOKEN_KEY)
    );
    const [user, setUser] = useState<AuthUser | null>(() => {
        const raw = localStorage.getItem(STORAGE_USER_KEY);
        if (!raw) return null;
        try {
            return JSON.parse(raw) as AuthUser;
        } catch {
            return null;
        }
    });
    const [hospitalTimeZone, setTzState] = useState<string>(
        () => localStorage.getItem(STORAGE_TZ_KEY) || "UTC"
    );

    useEffect(() => {
        if (!token || !user) return;
        let cancelled = false;
        void apiFetchMyPermissions(token)
            .then((permissions) => {
                if (cancelled) return;
                setUser((prev) => {
                    if (!prev) return prev;
                    const updated = { ...prev, permissions };
                    localStorage.setItem(
                        STORAGE_USER_KEY,
                        JSON.stringify(updated)
                    );
                    return updated;
                });
            })
            .catch(() => {
                // Ignore transient errors on background permission sync.
            });
        return () => {
            cancelled = true;
        };
    }, [token]);

    const setHospitalTimeZone = useCallback((tz: string) => {
        localStorage.setItem(STORAGE_TZ_KEY, tz);
        setTzState(tz);
    }, []);

    const hasPermission = useCallback(
        (perm: Permission): boolean => {
            if (!user) return false;
            if (user.isAdmin) return true;
            if (user.permissions) {
                return user.permissions.includes(perm);
            }
            // Fallback before permissions sync completes
            if (perm === "AUDIT_READ" || perm === "AUDIT_VERIFY") {
                return user.roles.includes("AUDITOR");
            }
            if (perm === "BOOKINGS_EMERGENCY") {
                return user.roles.includes("EMERGENCY_COORDINATOR");
            }
            return (
                user.roles.includes("SCHEDULER") ||
                user.roles.includes("EMERGENCY_COORDINATOR")
            );
        },
        [user]
    );

    const login = useCallback((newToken: string, newUser: AuthUser) => {
        localStorage.setItem(STORAGE_TOKEN_KEY, newToken);
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(newUser));
        setToken(newToken);
        setUser(newUser);
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
        localStorage.removeItem(STORAGE_USER_KEY);
        setToken(null);
        setUser(null);
    }, []);

    const value = useMemo(
        () => ({
            token,
            user,
            hospitalTimeZone,
            setHospitalTimeZone,
            hasPermission,
            login,
            logout
        }),
        [
            token,
            user,
            hospitalTimeZone,
            setHospitalTimeZone,
            hasPermission,
            login,
            logout
        ]
    );

    return (
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextValue => {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error("useAuth must be used within AuthProvider");
    }
    return ctx;
};
