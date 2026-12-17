import dbConnect from './mongodb';
import PricingSettings from '@/models/PricingSettings';

export const DEFAULT_PANEL_ACTIVATION_FEE = 50000;

/** One-time child-panel activation fee in NGN (admin sets it in Admin → Pricing). */
export async function getPanelActivationFee(): Promise<number> {
  await dbConnect();
  const doc = await PricingSettings.findOne({ key: 'pricing' }).select('panelActivationFee').lean<{ panelActivationFee?: number }>();
  const fee = doc?.panelActivationFee;
  return typeof fee === 'number' && fee >= 0 ? fee : DEFAULT_PANEL_ACTIVATION_FEE;
}
