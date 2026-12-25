export const SITE = {
  phoneDisplay: "+91 96119 87667",
  phoneHref: "tel:+919611987667",
  email: "ibhanproperty@gmail.com",
  address: "Godrej Se7en, Joka, Kolkata 700104, West Bengal",
  hours: "Monday to Saturday, 9:30 am to 6:30 pm",
} as const;

export const COMPLEXES = ["Godrej Se7en", "DTC Southern Heights", "PS The 102", "Diamond Park"] as const;

export const OWNER_MESSAGE = "Hello Ibhan, please manage my flat in Joka.";
export const RENTER_MESSAGE = "Hello Ibhan, I am looking for a flat to rent in Joka.";

export function whatsappLink(message: string): string {
  return `https://wa.me/919611987667?text=${encodeURIComponent(message)}`;
}

const PRIVATE_PATHS = ["/admin", "/owner", "/tenant", "/vendor", "/account", "/accept-invite"];
export const isPrivatePath = (path: string) => PRIVATE_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

/** The public address of the site, for links inside messages. */
export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
