import type { Metadata } from 'next';
import { ExposureTwinScreen } from '@/components/screens/ExposureTwinScreen';

export const metadata: Metadata = {
  title: 'Exposure Digital Twin — HawaIQ',
  description: 'Interactive before-and-after respiratory dosimetry simulator using deterministic calculations and US EPA inhalation rates.',
};

export default function TwinPage() {
  return <ExposureTwinScreen />;
}
