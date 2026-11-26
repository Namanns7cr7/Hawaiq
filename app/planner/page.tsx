import type { Metadata } from 'next';
import { FamilyPlannerScreen } from '@/components/screens/FamilyPlannerScreen';

export const metadata: Metadata = {
  title: 'AI Family Routine Planner — HawaIQ',
  description: 'Personalized daily air-quality plans adapted to your family profiles, location, and 24-hour boundary-layer forecast.',
};

export default function PlannerPage() {
  return <FamilyPlannerScreen />;
}
