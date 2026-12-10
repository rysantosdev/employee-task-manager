import { openTaskStore } from './tasks.js';

const sampleTasks = [
  ['Organize shared team files', 'Archive outdated documents and update the folder index.', 'Completed', 5],
  ['Update internal FAQ', 'Add answers from the last team feedback session.', 'Completed', 4],
  ['Schedule the team check-in', 'Find a time that works for the operations group.', 'Pending', 12],
  ['Finalize weekly operations report', 'Compile updates and share the draft with the team.', 'Completed', 3],
  ['Refresh training materials', 'Update the quick-start guide and workshop notes.', 'Pending', 9],
  ['Audit inventory checklist', 'Cross-check supplies against the latest inventory list.', 'In Progress', 7],
  ['Review expense submissions', 'Check outstanding entries for complete documentation.', 'Pending', 6],
  ['Prepare onboarding checklist', 'Document first-week activities for new team members.', 'In Progress', 5],
];

const store = openTaskStore(process.env.DATABASE_PATH);
try {
  const now = new Date();
  const count = store.seedIfEmpty(sampleTasks.map(([title, description, status, offset]) => {
    const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset));
    return { title, description, status, dueDate: date.toISOString().slice(0, 10) };
  }));
  console.log(count ? `Inserted ${count} fictional tasks.` : 'The database already contains tasks. Sample data skipped.');
} finally {
  store.close();
}
