import { asyncHandler } from '../utils/asyncHandler.js';
import { exportUserData, importUserData } from '../services/dataTransferService.js';

export function createDataController(models) {
  return {
    exportData: asyncHandler(async (req, res) => {
      const payload = await exportUserData(req.user._id, models);
      const date = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tusk-export-${date}.json"`);
      res.status(200).send(JSON.stringify(payload, null, 2));
    }),

    importData: asyncHandler(async (req, res) => {
      const mode = String(req.query.mode || 'merge').toLowerCase();
      const result = await importUserData(req.user._id, req.body, { mode, models });
      res.status(201).json(result);
    }),
  };
}

const defaultController = createDataController();
export const { exportData, importData } = defaultController;
