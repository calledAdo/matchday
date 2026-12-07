import { Profile } from "../../../features/curators/profile";
export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  return <Profile id={(await params).id} />;
}
