import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { BugReport } from '../models/BugReport.js';

export const createBugReport = asyncHandler(async (req, res) => {
  const { subject, details } = req.body;
  if (!subject || !details) throw new AppError('Subject and details are required.', 400);

  const report = await BugReport.create({
    user: req.user?._id || null,
    name: req.user?.name || req.body.name || '',
    email: req.user?.email || req.body.email || '',
    subject,
    details,
    priority: 'Medium',
  });

  res.status(201).json({ report });
});

export const listBugReports = asyncHandler(async (_req, res) => {
  const reports = await BugReport.find().sort({ createdAt: -1 });
  res.json({ reports });
});

export const updateBugReport = asyncHandler(async (req, res) => {
  const report = await BugReport.findById(req.params.id);
  if (!report) throw new AppError('Bug report not found.', 404);

  const fields = ['status', 'priority', 'adminNote'];
  for (const field of fields) {
    if (req.body[field] !== undefined) report[field] = req.body[field];
  }
  await report.save();
  res.json({ report });
});
