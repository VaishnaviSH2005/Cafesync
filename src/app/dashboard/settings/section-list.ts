/** Every settings section. `words` is what the search box looks through. */
export const SECTIONS = [
  { key: "cafe", group: "Your café", label: "Café details", sub: "Name, logo, contact and address.", words: "name tagline cuisine logo cover phone email instagram facebook website address pincode locality landmark map location" },
  { key: "page", group: "Your café", label: "Public page text", sub: "What guests read about you.", words: "about story notice announcement banner message" },
  { key: "photos", group: "Your café", label: "Photos", sub: "The slideshow on your public page.", words: "photo gallery pictures images caption" },
  { key: "hours", group: "Your café", label: "Opening hours", sub: "When you are open.", words: "timings open close closed day week monday sunday" },
  { key: "legal", group: "Your café", label: "Licences & tax numbers", sub: "As verified by CafeSync. Printed on your bills.", words: "fssai gstin gst pan licence license legal" },
  { key: "look", group: "Your café", label: "Colour", sub: "Your brand colour.", words: "colour color theme brand appearance" },
  { key: "ordering", group: "Orders", label: "Ordering", sub: "How guests order.", words: "orders pause kitchen automatically accept phone mobile minimum location distance pay first takeaway closed" },
  { key: "reservations", group: "Orders", label: "Reservations", sub: "Table bookings.", words: "booking book table reserve confirm" },
  { key: "bill", group: "Money", label: "Bill design", sub: "How your printed and shared bill looks.", words: "bill receipt invoice print logo header footer layout font paper size preview watermark thank you message" },
  { key: "billing", group: "Money", label: "Billing & tax", sub: "Bills, GST, service charge and UPI.", words: "gst tax service charge upi scanner loyalty points print" },
  { key: "payments", group: "Money", label: "Online payments", sub: "Razorpay.", words: "razorpay key secret webhook card online" },
  { key: "happyhour", group: "Money", label: "Happy hour", sub: "Timed discounts.", words: "discount offer percent" },
  { key: "coupons", group: "Money", label: "Coupons", sub: "Codes for bills.", words: "coupon code discount promo" },
  { key: "reviews", group: "Guests", label: "WhatsApp reviews", sub: "Ask for reviews.", words: "review rating google whatsapp" },
  { key: "printers", group: "Devices", label: "Printers", sub: "Bills and kitchen tickets.", words: "printer thermal paper kot token pair agent" },
  { key: "login", group: "You", label: "My login", sub: "Your name, mobile, email and password.", words: "account name mobile phone email password sign in" },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["key"];
