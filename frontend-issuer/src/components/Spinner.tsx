export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" aria-hidden />
      {label && <p className="spinner-label">{label}</p>}
    </div>
  );
}
