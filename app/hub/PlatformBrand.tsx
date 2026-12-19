import Link from "next/link";
import { Mark } from "../Preferences";

export function PlatformBrand({href,label}: {href:string;label?:string}) {
  return <Link href={href} className="ac-brand" dir="ltr" aria-label={label}>
    <Mark/><span>Arab code</span>
  </Link>;
}
