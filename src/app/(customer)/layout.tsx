import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

/** The Customer pages (the menu and the Reservation page) share the header and the footer. Staff pages have their own. */
export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col font-sans text-[15px]">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
