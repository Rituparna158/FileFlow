const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const units = [
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3_600 },
  { unit: 'minute', seconds: 60 },
] as const;

export function formatRelativeTime(date: string): string {
  const elapsedSeconds = (Date.now() - new Date(date).getTime()) / 1000;
  const match = units.find(({ seconds }) => elapsedSeconds >= seconds);
  return match
    ? formatter.format(-Math.floor(elapsedSeconds / match.seconds), match.unit)
    : 'Just now';
}
