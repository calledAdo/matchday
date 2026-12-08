import { shareMetadata } from '../../../features/sharing/card-data';

export async function generateMetadata({ params }: { params: Promise<{ specId: string }> }) {
  return shareMetadata('market', (await params).specId);
}

export default function MarketLayout({ children }: { children: React.ReactNode }) {
  return children;
}
