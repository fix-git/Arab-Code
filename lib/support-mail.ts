export const supportAddress = "support@mail.arabcode.bmg-inc.web.id";
export const supportId = /^[a-zA-Z0-9_-]{43}$/;
export const supportHandle = /^[a-z][a-z0-9_-]{2,23}$/;
export const supportStatuses = ["new","read","resolved"] as const;
export type SupportStatus = typeof supportStatuses[number];
export type SupportHeader = {id:string;from:string;subject:string;received:number;status:SupportStatus};
export const supportMaxMessage = 7_000;
export const supportIngressBytes = 122_000;
