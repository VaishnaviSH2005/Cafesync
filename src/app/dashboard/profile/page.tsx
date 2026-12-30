import { redirect } from "next/navigation";

/** The café profile now lives in Settings. Old links and bookmarks still work. */
export default function ProfilePage() {
  redirect("/dashboard/settings?tab=cafe");
}
