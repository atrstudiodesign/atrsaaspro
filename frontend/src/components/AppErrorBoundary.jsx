import React from "react";

export default class AppErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (process.env.NODE_ENV !== "production") {
      // Keep diagnostics local during development; do not expose stack traces to users.
      console.error("ATR SAAS UI error", error, info);
    }
  }

  handleReload = () => {
    window