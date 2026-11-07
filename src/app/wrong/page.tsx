import { redirect } from "next/navigation";

export default function WrongPage() {
  redirect("/mistakes");
}
