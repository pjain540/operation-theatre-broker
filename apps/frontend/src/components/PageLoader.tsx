import React from "react";

interface PageLoaderProps {
    label?: string;
}

export const PageLoader: React.FC<PageLoaderProps> = ({
    label = "Loading..."
}) => (
    <div className="page-loader" role="status" aria-live="polite">
        <div className="loader-spinner" />
        <span style={{ fontSize: 13, color: "var(--muted)", fontWeight: 500 }}>
            {label}
        </span>
    </div>
);
