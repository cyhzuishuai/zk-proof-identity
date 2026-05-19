type Status = "idle" | "loading" | "success" | "error";

interface Props {
  status: Status;
  message?: string;
  detail?: string;
}

export function StatusBox({ status, message, detail }: Props) {
  if (status === "idle" && !message) return null;
  return (
    <div className={`status status-${status}`}>
      {message && <p className="status-msg">{message}</p>}
      {detail && <pre className="status-detail">{detail}</pre>}
    </div>
  );
}
