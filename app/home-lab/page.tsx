import type { Metadata } from 'next';
import { HomeAirLabScreen } from '@/components/screens/HomeAirLabScreen';

export const metadata: Metadata = {
  title: 'Home Air Lab — HawaIQ',
  description: 'Practical, budget-aware indoor air quality guidance and CADR engineering calculator.',
};

export default function HomeLabPage() {
  return <HomeAirLabScreen />;
}
