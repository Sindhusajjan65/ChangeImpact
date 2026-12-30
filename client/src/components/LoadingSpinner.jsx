function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="loading-box">
      <div className="spinner" aria-hidden="true" />
      <p className="muted">{label}</p>
    </div>
  );
}

export default LoadingSpinner;
