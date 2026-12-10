export function GooglePhotosIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2a5 5 0 0 0-5 5h5V2z" fill="#EA4335" />
      <path d="M12 2a5 5 0 0 1 5 5h-5V2z" fill="#FBBC04" />
      <path d="M22 12a5 5 0 0 0-5-5v5h5z" fill="#FBBC04" />
      <path d="M22 12a5 5 0 0 1-5 5v-5h5z" fill="#34A853" />
      <path d="M12 22a5 5 0 0 0 5-5h-5v5z" fill="#34A853" />
      <path d="M12 22a5 5 0 0 1-5-5h5v5z" fill="#4285F4" />
      <path d="M2 12a5 5 0 0 0 5 5v-5H2z" fill="#4285F4" />
      <path d="M2 12a5 5 0 0 1 5-5v5H2z" fill="#EA4335" />
    </svg>
  );
}
