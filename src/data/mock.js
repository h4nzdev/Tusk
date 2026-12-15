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

/* Mock GitHub activity (demo only). */
const REPO_ACTIVITY = {
  'hanz/bidit-mobile': {
    language: 'TypeScript',
    commits: [
      { sha: 'a1f3c9d', message: 'feat: add bid confirmation screen', author: 'hanz', time: '2 hours ago', stats: '+142 -18' },
      { sha: 'b7e2a10', message: 'fix: prevent double submit on place bid', author: 'hanz', time: '5 hours ago', stats: '+24 -9' },
      { sha: 'c9d4b22', message: 'refactor: clean up auction card styles', author: 'maria', time: 'Yesterday', stats: '+58 -61' },
      { sha: 'd2a8f11', message: 'chore: update expo and dependencies', author: 'hanz', time: '2 days ago', stats: '+12 -12' },
      { sha: 'e5c1b77', message: 'feat: add seller profile preview', author: 'maria', time: '3 days ago', stats: '+210 -6' },
    ],
    pulls: [
      { number: 24, title: 'Add bid confirmation and receipt view', author: 'hanz', branch: 'feat/bid-confirmation', state: 'Open', checks: 'Passing', stats: '+166 -27', updated: '2 hours ago' },
      { number: 23, title: 'Fix payment status refresh', author: 'maria', branch: 'fix/payment-refresh', state: 'Merged', checks: 'Passing', stats: '+44 -19', updated: 'Yesterday' },
      { number: 22, title: 'Improve onboarding copy', author: 'hanz', branch: 'chore/onboarding-copy', state: 'Merged', checks: 'Passing', stats: '+18 -18', updated: '3 days ago' },
    ],
    issues: [
      { number: 41, title: 'Bid button can submit twice on slow network', author: 'maria', state: 'Closed', labels: ['bug', 'mobile'], updated: '5 hours ago' },
      { number: 40, title: 'Add empty state for watchlist', author: 'hanz', state: 'Open', labels: ['ui', 'enhancement'], updated: '1 day ago' },
      { number: 39, title: 'Profile image is blurry on Android', author: 'maria', state: 'Open', labels: ['bug', 'android'], updated: '4 days ago' },
    ],
  },
  'hanz/bidit-web': {
    language: 'JavaScript',
    commits: [
      { sha: 'f3b9a20', message: 'feat: add seller dashboard filters', author: 'hanz', time: '1 hour ago', stats: '+96 -14' },
      { sha: 'a8c4d10', message: 'fix: correct total price on checkout', author: 'maria', time: 'Yesterday', stats: '+18 -7' },
      { sha: 'b2e7c55', message: 'style: tighten spacing on project cards', author: 'hanz', time: '2 days ago', stats: '+32 -28' },
      { sha: 'c1d9e44', message: 'docs: update setup notes in README', author: 'maria', time: '4 days ago', stats: '+22 -3' },
    ],
    pulls: [
      { number: 12, title: 'Seller dashboard filters and search', author: 'hanz', branch: 'feat/dashboard-filters', state: 'Open', checks: 'Passing', stats: '+120 -20', updated: '1 hour ago' },
      { number: 11, title: 'Checkout total fix', author: 'maria', branch: 'fix/checkout-total', state: 'Merged', checks: 'Passing', stats: '+18 -7', updated: 'Yesterday' },
    ],
    issues: [
      { number: 18, title: 'Checkout shows wrong total with discount', author: 'hanz', state: 'Closed', labels: ['bug', 'checkout'], updated: 'Yesterday' },
      { number: 17, title: 'Add loading state to dashboard table', author: 'maria', state: 'Open', labels: ['ui'], updated: '3 days ago' },
    ],
  },
  'hanz/tusk-api': {
    language: 'Node.js',
    commits: [
      { sha: 'd7a1c33', message: 'feat: add project summary endpoint', author: 'hanz', time: '3 hours ago', stats: '+188 -10' },
      { sha: 'e2f4b90', message: 'fix: handle missing auth header', author: 'maria', time: 'Yesterday', stats: '+15 -4' },
      { sha: 'f9b2d71', message: 'test: add checks for task status updates', author: 'hanz', time: '2 days ago', stats: '+74 -0' },
      { sha: 'a3c8e12', message: 'chore: clean up env config', author: 'maria', time: '5 days ago', stats: '+9 -11' },
    ],
    pulls: [
      { number: 9, title: 'Project summary endpoint', author: 'hanz', branch: 'feat/project-summary', state: 'Open', checks: 'Passing', stats: '+201 -12', updated: '3 hours ago' },
      { number: 8, title: 'Auth header validation', author: 'maria', branch: 'fix/auth-header', state: 'Merged', checks: 'Passing', stats: '+15 -4', updated: 'Yesterday' },
    ],
    issues: [
      { number: 14, title: 'API returns 500 when auth header is missing', author: 'hanz', state: 'Closed', labels: ['bug', 'api'], updated: 'Yesterday' },
      { number: 13, title: 'Add rate limit for public endpoints', author: 'maria', state: 'Open', labels: ['security'], updated: '6 days ago' },
    ],
  },
}

function genericActivity(repoName) {
  const short = repoName.split('/').pop() || 'project'
  return {
    language: '—',
    commits: [
      { sha: 'c0ffee1', message: `feat: update ${short} main flow`, author: 'you', time: 'Today', stats: '+64 -8' },
      { sha: 'bada551', message: `fix: small bug in ${short}`, author: 'you', time: 'Yesterday', stats: '+12 -3' },
      { sha: 'feed123', message: `chore: clean up ${short} files`, author: 'you', time: '2 days ago', stats: '+20 -20' },
    ],
    pulls: [
      { number: 1, title: `Improve ${short} setup`, author: 'you', branch: 'feat/setup', state: 'Open', checks: 'Passing', stats: '+40 -5', updated: 'Today' },
    ],
    issues: [
      { number: 1, title: `Review ${short} edge cases`, author: 'you', state: 'Open', labels: ['todo'], updated: 'Today' },
    ],
  }
}

export function getMockGithubActivity(repoName) {
  const key = String(repoName || '').trim().toLowerCase()
  const found = Object.entries(REPO_ACTIVITY).find(([name]) => name.toLowerCase() === key)
  const data = found ? found[1] : genericActivity(repoName || 'repository')
  return {
    language: data.language,
    commits: data.commits.map((c) => ({ ...c })),
    pulls: data.pulls.map((p) => ({ ...p })),
    issues: data.issues.map((i) => ({ ...i, labels: [...(i.labels || [])] })),
  }
}
