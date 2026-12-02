import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "../context/ToastContext";

interface RefreshButtonProps {
    queryKeys: string[][];
    label?: string;
}

export const RefreshButton: React.FC<RefreshButtonProps> = ({
    queryKeys,
    label = "Refresh"
}) => {
    const queryClient = useQueryClient();
    const toast = useToast();
    const [spinning, setSpinning] = useState(false);

    const handleRefresh = async () => {
        setSpinning(true);
        try {
            await Promise.all(
                queryKeys.map((key) =>
                    queryClient.invalidateQueries({ queryKey: key })
                )
            );
            toast.info("Data refreshed.");
        } finally {
            window.setTimeout(() => setSpinning(false), 300);
        }
    };

    return (
        <button
            type="button"
            className="btn"
            onClick={handleRefresh}
            disabled={spinning}
            title="Refresh page data"
            aria-label="Refresh page data"
        >
            <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={spinning ? "spin-icon" : ""}
            >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{spinning ? "Refreshing..." : label}</span>
        </button>
    );
};
