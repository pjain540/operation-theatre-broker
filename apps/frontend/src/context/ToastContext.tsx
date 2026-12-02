import React, {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState
} from "react";

export type ToastKind = "success" | "error" | "warn" | "info";

interface ToastItem {
    id: number;
    kind: ToastKind;
    message: string;
}

interface ToastContextValue {
    showToast: (kind: ToastKind, message: string) => void;
    success: (message: string) => void;
    error: (message: string) => void;
    warn: (message: string) => void;
    info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
    children
}) => {
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const dismiss = useCallback((id: number) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const showToast = useCallback(
        (kind: ToastKind, message: string) => {
            const id = nextToastId++;
            setToasts((prev) => [...prev.slice(-4), { id, kind, message }]);
            window.setTimeout(() => {
                dismiss(id);
            }, 4500);
        },
        [dismiss]
    );

    const value = useMemo<ToastContextValue>(
        () => ({
            showToast,
            success: (msg: string) => showToast("success", msg),
            error: (msg: string) => showToast("error", msg),
            warn: (msg: string) => showToast("warn", msg),
            info: (msg: string) => showToast("info", msg)
        }),
        [showToast]
    );

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="toast-stack" aria-live="polite">
                {toasts.map((t) => (
                    <div
                        key={t.id}
                        className={`toast-top toast-${t.kind}`}
                        role="alert"
                    >
                        <span>{t.message}</span>
                        <button
                            type="button"
                            onClick={() => dismiss(t.id)}
                            aria-label="Dismiss notification"
                            style={{
                                background: "none",
                                border: "none",
                                color: "inherit",
                                cursor: "pointer",
                                fontWeight: 700,
                                fontSize: 16,
                                lineHeight: 1
                            }}
                        >
                            ×
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
};

export const useToast = (): ToastContextValue => {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        throw new Error("useToast must be used within ToastProvider");
    }
    return ctx;
};
