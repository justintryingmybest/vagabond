/** Plays a recorded recap video on the website. */
export function VideoPreview({ uri, label }: { uri: string; label: string }) {
  return (
    <video
      src={uri}
      aria-label={label}
      controls
      autoPlay
      loop
      muted
      playsInline
      style={{ width: 270, height: 480, borderRadius: 20, backgroundColor: '#14142B' }}
    />
  );
}
