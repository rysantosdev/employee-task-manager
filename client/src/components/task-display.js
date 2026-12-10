import { CircleCheck, CircleDashed, Clock3 } from 'lucide-react';

export const statuses = {
  Pending: { tone: 'pending', Icon: Clock3 },
  'In Progress': { tone: 'progress', Icon: CircleDashed },
  Completed: { tone: 'complete', Icon: CircleCheck },
};

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatDate(date) {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
