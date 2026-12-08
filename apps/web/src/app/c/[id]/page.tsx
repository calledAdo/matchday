import { Profile } from "../../../features/curators/profile";
import { shareMetadata } from '../../../features/sharing/card-data';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return shareMetadata('curator', (await params).id);
}

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  return <Profile id={(await params).id} />;
}
