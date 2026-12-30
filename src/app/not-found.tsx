import Link from "next/link";
import { Empty } from "@/components/ui";

export default function NotFound() {
  return (
    <Empty title="Page not found" isPage>
      <p>This game or page may no longer be available.</p>
      <Link href="/" className="btn mt-4">Go to dashboard</Link>
    </Empty>
  );
}
