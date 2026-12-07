import { notFound, redirect } from "next/navigation";

export default async function Page({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (kind !== "socks" && kind !== "hats") notFound();
  redirect(kind === "socks" ? "/?studio=sock" : "/?studio=hat");
}
