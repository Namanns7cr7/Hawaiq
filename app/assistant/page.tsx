import type { Metadata } from 'next';
import { AssistantScreen } from '@/components/screens/AssistantScreen';

export const metadata: Metadata = {
  title: 'HawaIQ Assistant — Grounded Air-Pollution AI',
  description: 'Conversational AI assistant executing real server-side air quality and dosimetry tools with zero invented AQI readings or clinical claims.',
};

export default function AssistantPage() {
  return <AssistantScreen />;
}
