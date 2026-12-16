import mongoose from 'mongoose';

const siteConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    launchDate: { type: String, default: '2026-12-31T23:59:59+08:00' },
    launchLabel: { type: String, default: 'Public launch', trim: true },
    launchEnabled: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const SiteConfig = mongoose.model('SiteConfig', siteConfigSchema);
