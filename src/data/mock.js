/* ------------------------------------------------------------
   Tusk — frontend demo constants
   The workspace starts empty. No backend is connected.
   ------------------------------------------------------------ */

export const taskStatuses = ['To do', 'In progress', 'In review', 'Completed']
export const priorities = ['Low', 'Medium', 'High', 'Urgent']

export const assistantPrompts = [
  'How is this project progressing?',
  'What is blocking this project?',
  'Summarise the latest GitHub activity',
  'Which tasks are overdue?',
  'What should I tell the client next?',
]

/* Mock assistant replies. `blocks` drive the GenUI response renderer. */
export const assistantReplies = [
  {
    match: /block|risk|delay/i,
    text: 'These are the main blockers in the demo view. In a real workspace, this answer would come from your live project data.',
    blocks: [
      {
        type: 'timeline',
        title: 'Path to unblock',
        items: [
          { label: 'Confirm the blocker owner', meta: 'In progress', state: 'active' },
          { label: 'Remove the dependency', meta: 'Waiting', state: 'waiting' },
          { label: 'Ship the next milestone', meta: 'Not started', state: 'todo' },
        ],
      },
      {
        type: 'tasks',
        title: 'Blockers to watch',
        tasks: [
          { title: 'Review the highest-risk task', meta: 'High priority', state: 'overdue' },
          { title: 'Send a client update', meta: 'Recommended next step', state: 'open' },
        ],
      },
    ],
    sources: [
      { kind: 'Workspace', label: 'Demo project data', meta: 'Sample answer' },
      { kind: 'Tasks', label: 'Task status summary', meta: 'Sample answer' },
    ],
  },
  {
    match: /github|commit|pull request|pr\b|activity|repo/i,
    text: 'GitHub is not connected in this demo. This is a sample of how repository activity would appear.',
    blocks: [
      {
        type: 'github',
        title: 'Latest activity',
        items: [
          { repo: 'owner/repository', detail: 'feat: example commit message', meta: 'sample · just now', tone: 'blue' },
          { repo: 'owner/repository', detail: 'fix: example follow-up', meta: 'sample · earlier', tone: 'purple' },
        ],
      },
      {
        type: 'stats',
        title: 'Sample summary',
        stats: [
          { label: 'Commits', value: 0 },
          { label: 'PRs opened', value: 0 },
          { label: 'PRs merged', value: 0 },
          { label: 'Issues closed', value: 0 },
        ],
        chart: [
          { label: 'Mon', value: 1 },
          { label: 'Tue', value: 2 },
          { label: 'Wed', value: 1 },
          { label: 'Thu', value: 3 },
          { label: 'Fri', value: 1 },
        ],
      },
    ],
    sources: [
      { kind: 'GitHub', label: 'No live connection', meta: 'Demo only' },
    ],
  },
  {
    match: /task|todo|to do|overdue|deadline|assigned/i,
    text: 'Here is a sample task summary. Create real tasks in your workspace to track actual work.',
    blocks: [
      {
        type: 'tasks',
        title: 'Tasks to review',
        tasks: [
          { title: 'Create your first project', meta: 'Start here', state: 'open' },
          { title: 'Add a task with a due date', meta: 'Then track progress', state: 'open' },
        ],
      },
      {
        type: 'features',
        title: 'Work by status',
        items: [
          { label: 'Completed', value: 0, tone: 'green' },
          { label: 'In review', value: 0, tone: 'purple' },
          { label: 'In progress', value: 0, tone: 'blue' },
          { label: 'To do', value: 0, tone: 'gray' },
        ],
      },
    ],
    sources: [
      { kind: 'Tasks', label: 'Workspace tasks', meta: 'Sample answer' },
    ],
  },
  {
    match: /shipped|recent|done|complete|progress|summar|next|client/i,
    text: 'This is a sample progress summary. Once you add projects, tasks and updates, this view can reflect real progress.',
    blocks: [
      {
        type: 'progress',
        title: 'Project progress',
        percent: 0,
        status: 'Not started',
        dueLabel: 'Create a project to begin',
        metrics: [
          { label: 'Tasks complete', value: '0 / 0' },
          { label: 'Open PRs', value: '0' },
          { label: 'Last update', value: '—' },
        ],
      },
      {
        type: 'timeline',
        title: 'Suggested next steps',
        items: [
          { label: 'Create a project', meta: 'Add a client and goal', state: 'active' },
          { label: 'Add tasks', meta: 'Track the work', state: 'todo' },
          { label: 'Publish an update', meta: 'Share progress with the client', state: 'todo' },
        ],
      },
    ],
    sources: [
      { kind: 'Workspace', label: 'Empty workspace', meta: 'Demo only' },
    ],
  },
]

export const fallbackReply = {
  text: 'This demo assistant gives sample answers only. Connect a real assistant later to use your live project data.',
  blocks: [
    {
      type: 'progress',
      title: 'Workspace snapshot',
      percent: 0,
      status: 'Empty workspace',
      dueLabel: 'No projects yet',
      metrics: [
        { label: 'Projects', value: '0' },
        { label: 'Tasks', value: '0' },
        { label: 'Updates', value: '0' },
      ],
    },
  ],
  sources: [{ kind: 'Workspace', label: 'Demo mode', meta: 'No AI connected' }],
}
