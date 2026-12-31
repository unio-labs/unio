import type { Metadata } from "next";
import Landing from "@/components/Landing";

export const metadata: Metadata = {
  title: { absolute: "Unio: one API key, up to 10 models" },
};

export default function HomePage() {
  return <Landing />;
}
