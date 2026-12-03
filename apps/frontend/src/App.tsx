import React, { Suspense, lazy } from "react";
import {
    BrowserRouter,
    NavLink,
    Navigate,
    Route,
    Routes
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { PageLoader } from "./components/PageLoader";

const LoginPage = lazy(() => import("./pages/LoginPage"));
const TimelinePage = lazy(() => import("./pages/TimelinePage"));
const BookingsPage = lazy(() => import("./pages/BookingsPage"));
const BookingFormPage = lazy(() => import("./pages/BookingFormPage"));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage"));
const HoldsPage = lazy(() => import("./pages/HoldsPage"));
const AuditPage = lazy(() => import("./pages/AuditPage"));
const UsersPage = lazy(() => import("./pages/UsersPage"));
const PermissionsPage = lazy(() => import("./pages/PermissionsPage"));

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 10_000,
            refetchOnWindowFocus: true
        }
    }
});

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({
    children
}) => {
    const { user, hasPermission, logout } = useAuth();
    const isAuditor =
        hasPermission("AUDIT_READ") || hasPermission("AUDIT_VERIFY");
    const isAdmin = Boolean(user?.isAdmin);
    const canWrite =
        hasPermission("BOOKINGS_WRITE") ||
        hasPermission("BOOKINGS_EMERGENCY");

    const initials = (user?.name ?? "U")
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

    return (
        <div className="app-layout">
            <aside className="sidebar">
                <div>
                    <div className="sidebar-brand">
                        <span>~^~</span>
                        <span>OT Slot Broker</span>
                    </div>
                    <nav className="sidebar-nav">
                        <NavLink
                            to="/dashboard"
                            className={({ isActive }) =>
                                `nav-item ${isActive ? "active" : ""}`
                            }
                        >
                            Dashboard / Schedule
                        </NavLink>
                        <NavLink
                            to="/bookings"
                            end
                            className={({ isActive }) =>
                                `nav-item ${isActive ? "active" : ""}`
                            }
                        >
                            Bookings
                        </NavLink>
                        {canWrite && (
                            <NavLink
                                to="/bookings/new"
                                className={({ isActive }) =>
                                    `nav-item ${isActive ? "active" : ""}`
                                }
                            >
                                Create Booking
                            </NavLink>
                        )}
                        <NavLink
                            to="/resources"
                            className={({ isActive }) =>
                                `nav-item ${isActive ? "active" : ""}`
                            }
                        >
                            Resources
                        </NavLink>
                        <NavLink
                            to="/holds"
                            className={({ isActive }) =>
                                `nav-item ${isActive ? "active" : ""}`
                            }
                        >
                            Holds
                        </NavLink>
                        {isAuditor && (
                            <NavLink
                                to="/audit"
                                className={({ isActive }) =>
                                    `nav-item ${isActive ? "active" : ""}`
                                }
                            >
                                Audit Logs
                            </NavLink>
                        )}
                        {isAdmin && (
                            <>
                                <NavLink
                                    to="/users"
                                    className={({ isActive }) =>
                                        `nav-item ${isActive ? "active" : ""}`
                                    }
                                >
                                    User Management
                                </NavLink>
                                <NavLink
                                    to="/permissions"
                                    className={({ isActive }) =>
                                        `nav-item ${isActive ? "active" : ""}`
                                    }
                                >
                                    Permissions
                                </NavLink>
                            </>
                        )}
                    </nav>
                </div>

                <div className="sidebar-footer">
                    {user && (
                        <div className="user-pill">
                            <div className="avatar-circle">{initials}</div>
                            <div style={{ fontSize: 12 }}>
                                <div style={{ fontWeight: 600 }}>
                                    {user.name}
                                </div>
                                <div style={{ opacity: 0.75 }}>
                                    {user.isAdmin
                                        ? "ADMIN"
                                        : user.roles.join(", ")}
                                </div>
                            </div>
                        </div>
                    )}
                    <button
                        type="button"
                        className="btn btn-danger"
                        style={{ justifyContent: "center" }}
                        onClick={logout}
                    >
                        Logout
                    </button>
                </div>
            </aside>

            <main className="main-area">{children}</main>
        </div>
    );
};

const AppRoutes: React.FC = () => {
    const { token, user, hasPermission } = useAuth();
    const isAuditor =
        hasPermission("AUDIT_READ") || hasPermission("AUDIT_VERIFY");
    const isAdmin = Boolean(user?.isAdmin);

    const wrap = (el: React.ReactNode) =>
        token ? (
            <ProtectedLayout>{el}</ProtectedLayout>
        ) : (
            <Navigate to="/login" replace />
        );

    return (
        <BrowserRouter>
            <Suspense fallback={<PageLoader label="Loading page..." />}>
                <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/dashboard" element={wrap(<TimelinePage />)} />
                    <Route path="/timeline" element={wrap(<TimelinePage />)} />
                    <Route path="/bookings" element={wrap(<BookingsPage />)} />
                    <Route
                        path="/bookings/new"
                        element={wrap(<BookingFormPage />)}
                    />
                    <Route
                        path="/bookings/:id/edit"
                        element={wrap(<BookingFormPage />)}
                    />
                    <Route path="/resources" element={wrap(<ResourcesPage />)} />
                    <Route path="/holds" element={wrap(<HoldsPage />)} />
                    <Route
                        path="/audit"
                        element={
                            token && isAuditor ? (
                                <ProtectedLayout>
                                    <AuditPage />
                                </ProtectedLayout>
                            ) : (
                                <Navigate to="/dashboard" replace />
                            )
                        }
                    />
                    <Route
                        path="/users"
                        element={
                            token && isAdmin ? (
                                <ProtectedLayout>
                                    <UsersPage />
                                </ProtectedLayout>
                            ) : (
                                <Navigate to="/dashboard" replace />
                            )
                        }
                    />
                    <Route
                        path="/permissions"
                        element={
                            token && isAdmin ? (
                                <ProtectedLayout>
                                    <PermissionsPage />
                                </ProtectedLayout>
                            ) : (
                                <Navigate to="/dashboard" replace />
                            )
                        }
                    />
                    <Route
                        path="*"
                        element={
                            <Navigate
                                to={token ? "/dashboard" : "/login"}
                                replace
                            />
                        }
                    />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
};

export const App: React.FC = () => (
    <QueryClientProvider client={queryClient}>
        <ToastProvider>
            <AuthProvider>
                <AppRoutes />
            </AuthProvider>
        </ToastProvider>
    </QueryClientProvider>
);

export default App;
