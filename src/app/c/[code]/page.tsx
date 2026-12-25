import type { Metadata } from "next";
import { Circle } from "@/components/circle";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Circle ${(await params).code.slice(0, 5).toUpperCase()}` };
}

export default async function Page({ params }: Props) {
  return <Circle code={(await params).code.toUpperCase()} />;
}
