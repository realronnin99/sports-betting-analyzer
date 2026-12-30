import { ImageResponse } from "next/og";
import { AppIcon } from "@/components/app-icon";

/** Android needs a PNG to install the app. The margin keeps the mark whole when the phone cuts it to a circle. */
export function GET() {
  return new ImageResponse(<AppIcon size={512} padding={40} />, { width: 512, height: 512 });
}
