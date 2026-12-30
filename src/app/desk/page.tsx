import { redirect } from "next/navigation";

/** Legacy URL — newsletter archive lives on `/articles`. */
export default function DeskPage() {
  redirect("/articles");
}