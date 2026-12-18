import dynamic from "next/dynamic";

// Keep the Markdown and HTML parsers off unrelated portal pages.
export const Bio = dynamic(() => import("./BioContent"));
