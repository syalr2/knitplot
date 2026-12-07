import { notFound, redirect } from "next/navigation";

export default async function Page({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (
    process.env.NODE_ENV !== "development" ||
    (kind !== "socks" && kind !== "hats")
  )
    notFound();
  redirect(kind === "socks" ? "/?studio=sock" : "/?studio=hat");
}
