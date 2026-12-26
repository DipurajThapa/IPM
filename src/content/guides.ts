export interface Guide {
  slug: string;
  title: string;
  summary: string;
  category: string;
  publishedAt: string;
  updatedAt?: string;
  coverImage: string;
  coverAlt: string;
  /** The picture on the guide's own page. The cover is only used in the list of guides. */
  articleImage: string;
  articleAlt: string;
  sections: { heading: string; paragraphs: string[] }[];
}


const RENTING_OUT: Guide = {
  slug: "5-checks-before-you-rent-out-your-flat-joka",
  title: "5 checks before you rent out your flat in Joka",
  summary:
    "Plumbing, the electricity meter, society rules, tenant papers and a photo record: five checks to finish before you hand over the keys to a Joka flat.",
  category: "Rental & Society Compliance",
  publishedAt: "2026-03-12T09:00:00.000Z",
  coverImage: "/images/blog-rental-readiness.webp",
  coverAlt: "Flat keys and a handover folder on a wooden table in morning light",
  articleImage: "/images/switchboard-check.webp",
  articleAlt: "Hands testing a wall switchboard in an empty flat, with a checklist on a stool",
  sections: [
    {
      heading: "",
      paragraphs: [
        "Most arguments at the end of a tenancy are about something nobody wrote down at the start. Was the geyser already leaking? How many keys were there? What did the meter say?",
        "These five checks settle those questions before a tenant moves in. Start about two weeks before the first viewing, so there is time to fix what you find.",
      ],
    },
    {
      heading: "1. Run every tap, flush and switch",
      paragraphs: [
        "A flat that has been closed for months hides its faults. Rubber washers dry out, drains lose the water that blocks smells, and a slow drip goes unseen. Turn the water supply back on, leave it on for a day, then go round the whole flat.",
        "• Open each tap fully, then look under the sink and basin for drips.",
        "• Flush each toilet twice and check that the tank refills and stops.",
        "• Run the geyser and look at the valve and pipe joints while it heats.",
        "• Try every switch, fan regulator, AC point and the main trip switch.",
        "• Open and shut each window, balcony door and lock.",
        "A worn tap or valve is a small job in an empty flat. After move-in, the same job needs the tenant at home and water shut off in a lived-in kitchen. If you want someone to arrange it, our [maintenance and repairs](/property-management#repairs) service sends a written quote first.",
      ],
    },
    {
      heading: "2. Photograph the electricity meter and clear old bills",
      paragraphs: [
        "On handover day, photograph the electricity meter with the reading visible. Write the reading, the date and the consumer number from the bill on the handover sheet, and have both sides sign it. From that line onwards, everyone knows whose units are whose.",
        "Clear your own electricity and society maintenance dues first. Many societies check for unpaid maintenance before they let a new tenant move in.",
      ],
    },
    {
      heading: "3. Ask the society office for its tenant rules",
      paragraphs: [
        "Every society has its own form, moving hours and charges, and they change when the committee changes. Ask the office for the current list in writing instead of relying on what a neighbour did last year.",
        "Our guide to [what Joka societies ask before a tenant moves in](/blog/what-joka-housing-societies-ask-before-tenant-move-in) lists the usual papers.",
      ],
    },
    {
      heading: "4. Collect tenant papers and inform the police",
      paragraphs: [
        "Before you sign the agreement, collect a photo ID and proof of work or study for every adult who will live in the flat. Keep copies with the agreement.",
        "Kolkata Police has ordered owners to give tenant details to the local police station. A July 2025 order also covered domestic help and allowed details to be sent through the Bondhu app, as [Millennium Post reported](https://www.millenniumpost.in/bengal/kolkata-police-mandates-tenant-domestic-help-verification-624515). Orders like this run for a fixed period and are then renewed. Parts of Joka come under a different police district, so ask your society office which station covers the address, get the current form there and keep the receipt.",
      ],
    },
    {
      heading: "5. Take a dated photo of every room",
      paragraphs: [
        "Once the flat is clean and empty, photograph it room by room. Include walls, floors, wardrobes inside and out, kitchen counters, bathroom fittings and the full set of keys laid out on a table.",
        "Share the photos with the tenant on the day of handover and ask them to point out anything you missed. When they leave, compare the same views. That record is the fairest way to decide what comes out of the deposit.",
      ],
    },
    {
      heading: "Before you hand over the keys",
      paragraphs: [
        "Have these in one folder: the signed agreement, ID copies, the police receipt, the society form, the meter reading, the key count and the photos. If you live outside Kolkata, read [how to manage a Joka flat from a distance](/blog/managing-joka-flat-from-another-city-or-abroad) as well, because it covers tax on rent paid to owners abroad.",
        "We can do all five checks for you as part of [rental management](/property-management#renting). You choose the tenant, and the rent goes straight to your bank account.",
      ],
    },
  ],
};

const MONSOON: Guide = {
  slug: "monsoon-prep-checklist-kolkata-flats",
  title: "Monsoon checklist for Kolkata flats, vacant or lived in",
  summary:
    "What to check in a Kolkata flat before the June rain: balcony drains, window seals, AC pipe holes, trip switches and damp, with extra steps for closed flats.",
  category: "Monsoon & Structural Care",
  publishedAt: "2026-03-28T09:00:00.000Z",
  coverImage: "/images/joka-monsoon-balcony.webp",
  coverAlt: "Clean apartment balcony with floor tiles and a clear drain outlet",
  articleImage: "/images/monsoon-rain.webp",
  articleAlt: "Heavy rain on closed balcony doors, with a rolled towel along the sill",
  sections: [
    {
      heading: "",
      paragraphs: [
        "The monsoon usually reaches Kolkata around the second week of June. Do these checks in May, while everything is still dry and a plumber or painter is easy to book.",
      ],
    },
    {
      heading: "Balconies and drains",
      paragraphs: [
        "Leaves and dust collect in balcony corners through the dry months and set hard over the drain. When the first heavy rain comes, water stands against the sliding door and finds its way under the skirting.",
        "• Lift the drain cover, clear it by hand and pour a full bucket of water through.",
        "• Watch how long the water takes to go. If it lingers, the pipe needs cleaning too.",
        "• On a top floor, ask the society when the roof outlets were last cleared.",
        "• Move plant pots off the drain line and raise them off the floor.",
      ],
    },
    {
      heading: "Windows, walls and AC pipes",
      paragraphs: [
        "Look at the rubber strip around each window. If it is cracked or has pulled out of the corner, rain driven by wind will come through. Do the same for the hole where the AC pipe passes through the wall, which is often left unsealed after a service.",
        "Check outside-facing walls for bubbled paint, brown rings or a powdery white crust. Those are signs of water already inside the wall. Painting over them hides the problem until the next season, so find out where the water is coming from first.",
      ],
    },
    {
      heading: "Electrical safety",
      paragraphs: [
        "Press the test button on the main earth-leakage switch (marked T or Test on the board). It should cut the power at once. If it does not, call an electrician before the rain starts, because that switch is what protects people when damp reaches a wire.",
        "Balcony lights, outdoor sockets and the doorbell are the usual places where water gets in. Ask the electrician to look at their covers while they are there.",
      ],
    },
    {
      heading: "If the flat is closed",
      paragraphs: [
        "Closed flats suffer most. Between June and September the air stays damp for weeks, and mould grows on curtains, mattresses and the backs of wardrobes.",
        "• Have someone open the windows for a few hours on a dry day, at least once a month and ideally every two weeks.",
        "• Run every tap and flush, so the water in the drain bends is replaced and smells stay out.",
        "• Leave wardrobe and kitchen cabinet doors slightly open.",
        "• Put moisture absorbers in wardrobes and change them when they fill up.",
        "• Take bedding and curtains down, or pack them dry.",
        "• Photograph ceilings and window corners at each visit, so you can see whether a stain is growing.",
        "This is the work we do under [vacant flat care](/property-management#vacant). You get dated photos after every visit.",
      ],
    },
    {
      heading: "After the first heavy rain",
      paragraphs: [
        "Go back within a day or two of the first real downpour. Ten minutes with a torch tells you more than any dry-weather check. Look at the ceiling below bathrooms, the wall under each window and the floor beside the balcony door.",
        "If you find a leak that starts in the flat above or in an outside wall, tell the society in writing and attach photos. Who pays often depends on where the water comes from, and a dated record helps.",
        "Getting a flat ready for a tenant at the same time? Start with [five checks before you rent it out](/blog/5-checks-before-you-rent-out-your-flat-joka).",
      ],
    },
  ],
};

const DISTANT_OWNERS: Guide = {
  slug: "managing-joka-flat-from-another-city-or-abroad",
  title: "How NRI and outstation owners can manage a flat in Joka",
  summary:
    "Keys, repairs, rent, tax and society papers: how to look after a flat in Joka, Kolkata when you live in another city or outside India.",
  category: "Vacant Home Care",
  publishedAt: "2026-04-04T09:00:00.000Z",
  coverImage: "/images/owner-video-call.webp",
  coverAlt: "Flat owner abroad seeing her empty flat on a laptop video call",
  articleImage: "/images/key-cabinet.webp",
  articleAlt: "Hand returning a set of flat keys to its hook in a key cabinet",
  sections: [
    {
      heading: "",
      paragraphs: [
        "Many Joka flats belong to people who live in Bengaluru, Dubai or London. A neighbour with a spare key works for a while. It stops working when a pipe bursts, a tenant leaves or the society sends a notice with a deadline.",
        "You can run the flat well from a distance if five things are agreed in writing at the start.",
      ],
    },
    {
      heading: "1. Who holds the keys, and who may enter",
      paragraphs: [
        "Count the keys, photograph them and write down who has each set. Agree that nobody enters without telling you first, except to stop a leak or an electrical fault.",
        "Societies are right to refuse strangers at the gate. Give the office a signed and dated letter that names the person acting for you and says what they may do, such as inspections, meter readings and letting in a plumber.",
      ],
    },
    {
      heading: "2. How repairs are approved",
      paragraphs: [
        "Set one rule: no paid work starts until you have seen photos of the fault and agreed to a written price. Ask for parts and labour on separate lines, because that is where quotes become hard to compare.",
        "• Photos of the fault before the work",
        "• A written quote that you approve by message or email",
        "• Someone present while the flat is open",
        "• Photos after the work, with the bill",
        "Decide in advance what counts as an emergency. Shutting off water or power to prevent damage should not need to wait for you to wake up in another time zone.",
      ],
    },
    {
      heading: "3. Where the rent goes",
      paragraphs: [
        "Have the tenant pay rent and deposit straight into your own account. If you are a non-resident, rent earned in India normally goes into an NRO account. Your manager's job is to track the date and follow up, not to hold your money.",
      ],
    },
    {
      heading: "4. Tax when the owner lives abroad",
      paragraphs: [
        "This one surprises both sides. When the owner is a non-resident for tax, the tenant generally has to deduct tax before paying the rent, whatever the amount. The usual rate is 30% plus surcharge and cess. Since 1 April 2026 the rule sits in [section 393 of the Income-tax Act 2025](https://www.incometaxindia.gov.in/w/section-393-6); before that it was section 195.",
        "• Tell the tenant your tax residence before the agreement is signed.",
        "• If your real tax will be lower, you can apply to the tax department for a certificate that allows a lower deduction.",
        "• You can claim a refund of extra tax by filing an Indian income tax return.",
        "Rates and forms change, and your country may have a tax treaty with India. Please confirm your own case with a chartered accountant. This guide is general information, not tax advice.",
      ],
    },
    {
      heading: "5. What you should hear every month",
      paragraphs: [
        "Scattered voice notes are hard to check later. Ask for one written update a month with the same items each time.",
        "• Date of each visit, with photos",
        "• Electricity meter reading",
        "• Rent received, or the follow-up made",
        "• Repairs done and their bills",
        "• Society notices and dates coming up, such as an agreement ending",
      ],
    },
    {
      heading: "Once a year, check the basics yourself",
      paragraphs: [
        "Confirm that society maintenance and property tax are paid, that your contact details with the society are current, and that the agreement end date is in your calendar. If the flat is closed, use our [monsoon checklist](/blog/monsoon-prep-checklist-kolkata-flats) every May.",
        "Ibhan can be the named person in Joka for a [closed or family-occupied flat](/property-management) or for a [rented one](/property-management#renting). You approve the spending and we send the proof.",
      ],
    },
  ],
};

const SOCIETY_RULES: Guide = {
  slug: "what-joka-housing-societies-ask-before-tenant-move-in",
  title: "What Joka housing societies ask before a tenant moves in",
  summary:
    "The papers, permissions and lift booking that housing societies in Joka usually want before move-in day, and the order in which to arrange them.",
  category: "Joka Community Guides",
  publishedAt: "2026-04-14T09:00:00.000Z",
  coverImage: "/images/blog-society-entry.webp",
  coverAlt: "Driveway and entrance pergola of a gated residential society",
  articleImage: "/images/hero-entrance.webp",
  articleAlt: "Front steps and wooden entrance doors of an apartment building",
  sections: [
    {
      heading: "",
      paragraphs: [
        "The agreement is signed, the truck is loaded, and security at the gate has no record of the new tenant. One missing form can cost a whole day.",
        "Rules differ between societies such as Godrej Se7en, DTC Southern Heights and PS The 102, and committees update them. Treat this as the list of things to ask about, then get the current version from your society office.",
      ],
    },
    {
      heading: "1. Maintenance dues cleared",
      paragraphs: [
        "Many offices will not process a new tenant while the owner owes maintenance. Pay what is due, then ask for a receipt or a no-dues note. Do this first, because everything else waits behind it.",
      ],
    },
    {
      heading: "2. Owner's letter and tenant details",
      paragraphs: [
        "Expect to submit a letter or form signed by the owner, along with papers for everyone moving in.",
        "• Names and phone numbers of all residents, including children",
        "• Photo ID of each adult, and a photograph if the society asks for one",
        "• Proof of work or study",
        "• A copy of the signed rental agreement",
        "• The receipt from the police station for tenant details",
        "If you are abroad, ask whether a scanned letter sent from your registered email address is accepted, or whether the office needs an original.",
      ],
    },
    {
      heading: "3. Moving day, the lift and charges",
      paragraphs: [
        "Furniture usually has to go in the service lift during set hours, and Sundays or public holidays may not be allowed. Some societies charge for moving, and some take a deposit that they return if nothing in the lobby is damaged.",
        "• Which days and hours are allowed?",
        "• How far ahead must the lift be booked?",
        "• What is the charge, what is the deposit, and when is it returned?",
        "• Where may the truck stop?",
      ],
    },
    {
      heading: "4. Parking, gate app and household help",
      paragraphs: [
        "Give the office vehicle numbers so stickers are ready. If the society uses a gate app, ask for the tenant to be added, and for an older tenant to be removed. Domestic help often need their own entry pass, and Kolkata Police orders have asked for their details too.",
      ],
    },
    {
      heading: "A simple timetable",
      paragraphs: [
        "• Two weeks before: ask the office for its form and clear the dues.",
        "• One week before: submit the owner's letter, ID copies and agreement.",
        "• Three or four days before: book the lift and confirm the truck's arrival time.",
        "• The day before: call the gate to check that the names are on the list.",
        "• On the day: take meter readings and room photos before the furniture comes in.",
        "The flat itself needs attention too. See [five checks before you rent out your flat](/blog/5-checks-before-you-rent-out-your-flat-joka). If you would like the society papers handled for you, that is part of our [rental management](/property-management#renting) service.",
      ],
    },
  ],
};

const JOKA_CORRIDOR_GUIDE: Guide = {
  slug: "joka-metro-corridor-and-gated-societies-guide",
  title: "Joka and the Purple Line corridor: a flat owner's guide",
  summary:
    "Connectivity on the Joka to Majerhat Metro, nearby schools and hospitals, rental demand drivers, and property care across Joka gated societies.",
  category: "Joka Community Guides",
  publishedAt: "2026-02-20T09:00:00.000Z",
  coverImage: "/images/card-maintenance.webp",
  coverAlt: "Well-maintained residential balcony with stone parapet, exterior wall sconce, and planters",
  articleImage: "/images/apartment-towers.webp",
  articleAlt: "Apartment towers with planted balconies above a line of trees",
  sections: [
    {
      heading: "",
      paragraphs: [
        "Most property owners in Joka bought inside large gated complexes along Diamond Harbour Road and adjacent internal lanes while working outside Kolkata or in other parts of the city. How easily a tenant or family reaches central Kolkata, schools, and hospitals shapes both upkeep needs and rental demand.",
        "This guide covers transport links, local institutions, housing formats in Joka (700104), and practical routines for owners who do not live on site.",
      ],
    },
    {
      heading: "1. Purple Line Metro and road connectivity",
      paragraphs: [
        "Joka sits along Diamond Harbour Road (NH-12) in South-West Kolkata. The Kolkata Metro Purple Line (Line 3) runs an operational elevated stretch of seven stations connecting Joka, Thakurpukur, Sakher Bazar, Behala Chowrasta, Behala Bazar, Taratala, and Majerhat.",
        "At Majerhat, commuters link directly to the suburban railway network, while the underground extension from Majerhat toward Mominpur, Park Street, and Esplanade remains under construction. In practical terms, residents working around Behala, Taratala, New Alipore, and Alipore already benefit from predictable peak-hour rail transit.",
      ],
    },
    {
      heading: "2. Colleges, schools, and healthcare anchors nearby",
      paragraphs: [
        "Tenant enquiries for Joka flats commonly come from families and professionals connected with institutions along the corridor:",
        "• Higher education and management: IIM Calcutta campus at Diamond Harbour Road, Joka.",
        "• Healthcare: ESI-PGIMSR and ESIC Medical College and Hospital at Joka, plus Bharat Sevashram Sangha Hospital nearby.",
        "• Schools: Vivekananda Mission School and Pailan World School within short driving distance.",
        "Because families often look ahead of the academic or corporate transfer cycle, keeping a flat clean, painted, and plumbing-tested before peak enquiry months avoids delays between viewings and move-in.",
      ],
    },
    {
      heading: "3. Gated townships and independent homes in Joka",
      paragraphs: [
        "Residential housing in Joka 700104 falls into two distinct categories, each with different day-to-day management requirements:",
        "• Large gated societies (such as Godrej Se7en, DTC Southern Heights, and PS The 102): Society committees regulate gate passes, vendor entry, move-in NOCs, service-lift booking, and monthly maintenance dues. Owners living away need local representation that keeps society dues clear and follows office checklists.",
        "• Independent houses and standalone floors (such as Diamond Park and nearby lanes): These require individual attention to terrace drainage, external walls, municipal tax records, and trusted key custody since there is no central estate office.",
      ],
    },
    {
      heading: "4. Keeping a Joka flat ready whether occupied or vacant",
      paragraphs: [
        "High South Kolkata humidity during the June to September monsoon puts closed apartments at risk of bathroom trap odours, balcony waterlogging, and wall damp. A regular fortnightly or monthly inspection keeps utility lines functional and catches leaks early.",
        "If you plan to keep your home closed or occupied by parents, explore our [property management service](/property-management). When you decide to let it out, review our [rental management service](/property-management#renting), see [verified rental flats in Joka](/rentals), or check [what Joka housing societies ask before tenant move-in](/blog/what-joka-housing-societies-ask-before-tenant-move-in).",
      ],
    },
  ],
};

export const GUIDES: readonly Guide[] = [
  RENTING_OUT,
  MONSOON,
  DISTANT_OWNERS,
  SOCIETY_RULES,
  JOKA_CORRIDOR_GUIDE,
];
