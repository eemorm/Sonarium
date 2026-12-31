"use client";
export default function ErrorState({ unstable_retry }: { unstable_retry?: () => void }) {
  return <div className="wrap interior"><h1>The archive is temporarily unavailable</h1><p>Try opening this page again in a moment.</p>
    <button className="button" onClick={() => unstable_retry ? unstable_retry() : window.location.reload()}>Try again</button>
  </div>;
}
