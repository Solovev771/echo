import { redirect } from "next/navigation";
import { requireUser } from "@/stash/access";

/** KM staff only see personal reporting — block warehouse routes. */
export default async function VenueAreaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user?.role === "staff") redirect("/stash/my");
  return children;
}
