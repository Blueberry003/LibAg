// tone: "info" (default), "ok" or "error"
export default function Notice({ tone = "info", children, className = "" }) {
  if (!children) return null;
  const toneClass = tone === "error" ? "notice-error" : tone === "ok" ? "notice-ok" : "";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`notice ${toneClass} ${className}`}>
      {children}
    </p>
  );
}
