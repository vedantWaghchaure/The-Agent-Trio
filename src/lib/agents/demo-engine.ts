import {
  addDaysToIsoDate,
  analyzeEventAssumptions,
  detectScheduleConflicts,
  enforceMonotonicTaskDeadlines,
  formatINR,
  getDaysUntilEvent,
  normalizeAndCalculateBudget,
  runDeterministicAudit,
} from "@/lib/calculations";
import {
  ChecklistItem,
  DevilsAdvocateOutput,
  EventInput,
  EventType,
  MastermindOutput,
  MastermindTask,
  ReviewIssue,
  ScheduleItem,
  WorkhorseOutput,
  BudgetCategoryInput,
} from "@/types/event-plan";
import {
  DevilsAdvocateSimpleConfig,
  MastermindSimpleConfig,
  RuntimeAgentPromptConfig,
  WorkhorseSimpleConfig,
} from "@/types/prompt-studio";

interface EventTemplate {
  defaultTitle: string;
  objectives: string[];
  budgetWeights: Record<string, number>;
  defaultDurationHours: number;
  scheduleBlocks: Array<{
    offsetMins: number;
    durationMins: number;
    activity: string;
    description: string;
    team: string;
    resources: string[];
  }>;
  resources: string[];
}

const EVENT_TEMPLATES: Record<EventType, EventTemplate> = {
  "College Fest": {
    defaultTitle: "Annual Campus Tech & Cultural Fest",
    objectives: [
      "Deliver a high-energy, safe campus showcase across stage performances, competitions, and sponsor booths.",
      "Maintain smooth student check-in, crowd flow, and zero stage changeover delays.",
      "Keep all student-committee vendor payouts strictly within the sanctioned INR budget.",
    ],
    budgetWeights: {
      Venue: 0.16,
      "Food and refreshments": 0.24,
      Decoration: 0.1,
      "Equipment and technology": 0.18,
      "Marketing and promotion": 0.08,
      Transportation: 0.05,
      Entertainment: 0.1,
      Miscellaneous: 0.03,
      "Emergency reserve": 0.06,
    },
    defaultDurationHours: 9,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 60,
        activity: "Venue Setup, Stage Rigging & Soundcheck",
        description: "Test main stage PA, wireless mics, LED backdrop, and power backup.",
        team: "Technical & Stage Crew",
        resources: ["PA System", "Wireless Mics", "DG Power Backup", "Stage Lighting"],
      },
      {
        offsetMins: 60,
        durationMins: 60,
        activity: "Participant Check-In & Wristband Desk",
        description: "Verify student IDs/QR passes, distribute fest bands and schedule cards.",
        team: "Registration Volunteers",
        resources: ["QR Check-In Tablets", "Wristbands", "Helpdesk Banners"],
      },
      {
        offsetMins: 120,
        durationMins: 45,
        activity: "Inaugural Ceremony & Keynote Address",
        description: "Dean/chief guest welcome, lamp lighting, and event rules briefing.",
        team: "Core Organizing Committee",
        resources: ["Podium Mic", "Ceremonial Kit", "Welcome Badges"],
      },
      {
        offsetMins: 180,
        durationMins: 120,
        activity: "Flagship Competitions & Hackathon / Cultural Prelims",
        description: "Parallel judging rounds across main auditorium and breakout zones.",
        team: "Event Track Leads",
        resources: ["Scorecards", "Timers", "Signage Boards", "Water Dispensers"],
      },
      {
        offsetMins: 300,
        durationMins: 60,
        activity: "Lunch & Food Court Service",
        description: "Staggered meal counter service with clear vegetarian/special diet counters.",
        team: "Hospitality & Catering Team",
        resources: ["Food Stalls", "Meal Coupons", "Waste Sorting Bins"],
      },
      {
        offsetMins: 375,
        durationMins: 105,
        activity: "Main Stage Finals & Pro-Show / Band Performance",
        description: "Top finalists showcase followed by evening headliner set.",
        team: "Stage Management & Security",
        resources: ["Barricades", "Stage Monitors", "Walkie-Talkies"],
      },
      {
        offsetMins: 495,
        durationMins: 45,
        activity: "Valedictory, Prize Distribution & Venue Handover",
        description: "Award trophies/certificates, thank sponsors, and complete cleanup.",
        team: "Core Committee & Housekeeping",
        resources: ["Trophies", "Certificates", "Cleanup Crew"],
      },
    ],
    resources: [
      "PA sound system, mixer, and 4 wireless microphones",
      "Generator / UPS power backup for main stage",
      "QR registration desks, wristbands, and directional signage",
      "Volunteer walkie-talkies and campus security coordination",
    ],
  },
  Workshop: {
    defaultTitle: "Hands-On Practical Skill Workshop",
    objectives: [
      "Ensure every participant has working Wi-Fi, seating, and hands-on lab materials before session start.",
      "Maintain crisp pacing across instructor demos, guided exercises, and Q&A.",
      "Stay within budget while offering quality refreshments and takeaway kits.",
    ],
    budgetWeights: {
      Venue: 0.24,
      "Food and refreshments": 0.26,
      Decoration: 0.05,
      "Equipment and technology": 0.2,
      "Marketing and promotion": 0.08,
      Transportation: 0.04,
      Entertainment: 0.0,
      Miscellaneous: 0.06,
      "Emergency reserve": 0.07,
    },
    defaultDurationHours: 5,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 45,
        activity: "Room Setup, Wi-Fi Load Test & AV Dry Run",
        description: "Verify projector clarity, power strips at every table, and backup hotspot.",
        team: "Tech Ops & Facilitator",
        resources: ["Projector/HDMI", "Extension Boards", "Wi-Fi Router"],
      },
      {
        offsetMins: 45,
        durationMins: 30,
        activity: "Attendee Arrival, Kit Handout & Tea",
        description: "Distribute workbooks, badges, and welcome tea/coffee.",
        team: "Check-In Desk",
        resources: ["Printed Workbooks", "Name Badges", "Tea/Coffee Counter"],
      },
      {
        offsetMins: 75,
        durationMins: 90,
        activity: "Module 1: Core Concepts & Live Walkthrough",
        description: "Instructor-led framework demonstration with guided checkpoints.",
        team: "Lead Instructor & Mentors",
        resources: ["Whiteboard", "Slide Deck", "Collar Mic"],
      },
      {
        offsetMins: 165,
        durationMins: 45,
        activity: "Working Lunch / High-Tea Networking Break",
        description: "Seated or buffet refreshments with peer introductions.",
        team: "Hospitality Lead",
        resources: ["Catering Setup", "Eco Cutlery", "Drinking Water"],
      },
      {
        offsetMins: 210,
        durationMins: 75,
        activity: "Module 2: Group Sprint & Mentored Build",
        description: "Participants solve real exercises with roaming mentor support.",
        team: "Lead Instructor & Mentors",
        resources: ["Sticky Notes", "Power Strips", "Mentor Roster"],
      },
      {
        offsetMins: 285,
        durationMins: 30,
        activity: "Demos, Feedback Survey & Certificates",
        description: "Lightning participant showcases, QR feedback form, and wrap-up.",
        team: "Program Coordinator",
        resources: ["Feedback QR", "Digital/Print Certificates"],
      },
    ],
    resources: [
      "HD projector/screen, HDMI/USB-C adapters, and collar mic",
      "Multi-socket power strips for participant laptops",
      "High-speed Wi-Fi plus 5G backup hotspot",
      "Printed participant kits, markers, and feedback QR standees",
    ],
  },
  "Birthday Party": {
    defaultTitle: "Milestone Birthday Celebration",
    objectives: [
      "Create a warm, memorable celebration with zero awkward timeline gaps.",
      "Coordinate cake arrival, photography, games/music, and dinner service seamlessly.",
      "Keep venue, decor, and catering strictly within the family INR budget.",
    ],
    budgetWeights: {
      Venue: 0.22,
      "Food and refreshments": 0.34,
      Decoration: 0.16,
      "Equipment and technology": 0.06,
      "Marketing and promotion": 0.02,
      Transportation: 0.04,
      Entertainment: 0.08,
      Miscellaneous: 0.02,
      "Emergency reserve": 0.06,
    },
    defaultDurationHours: 4,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 45,
        activity: "Decor Finalization, Photo Backdrop & Music Test",
        description: "Set balloon/floral arch, table centerpieces, cake table, and playlist.",
        team: "Decor & Host Family",
        resources: ["Balloon/Floral Backdrop", "Bluetooth/DJ Speaker", "Cake Stand"],
      },
      {
        offsetMins: 45,
        durationMins: 45,
        activity: "Guest Welcome, Mocktails & Candid Photos",
        description: "Greet arriving guests, serve welcome drinks, and capture family portraits.",
        team: "Host & Photographer",
        resources: ["Welcome Drink Counter", "Camera/Lighting", "Gift Table"],
      },
      {
        offsetMins: 90,
        durationMins: 45,
        activity: "Interactive Games & Emcee Activities",
        description: "Age-appropriate icebreakers, trivia, and group photo rounds.",
        team: "Emcee / Entertainment Lead",
        resources: ["Handheld Mic", "Game Props", "Small Prizes"],
      },
      {
        offsetMins: 135,
        durationMins: 30,
        activity: "Cake Cutting Ceremony & Birthday Toast",
        description: "Gather all guests, dim lights, sing birthday song, and serve cake.",
        team: "Host Family & Catering",
        resources: ["Birthday Cake", "Candles/Knife", "Cake Plates"],
      },
      {
        offsetMins: 165,
        durationMins: 60,
        activity: "Main Dinner Buffet & Music",
        description: "Open buffet counters with dedicated kids/veg/special dietary labels.",
        team: "Catering Staff",
        resources: ["Chafing Dishes", "Serving Staff", "Dietary Labels"],
      },
      {
        offsetMins: 225,
        durationMins: 25,
        activity: "Return Favors & Guest Farewell",
        description: "Distribute return gift bags and assist elderly guests with transport.",
        team: "Host Family",
        resources: ["Return Gift Bags", "Valet/Parking Coordination"],
      },
    ],
    resources: [
      "Theme backdrop, table settings, and dedicated cake table",
      "Sound system with cordless microphone for emcee/toasts",
      "Refrigerated storage or insulated box for birthday cake",
      "Return favor bags and clear food allergy labels",
    ],
  },
  Conference: {
    defaultTitle: "Industry Leadership & Tech Conference",
    objectives: [
      "Deliver punctual keynote and panel transitions with broadcast-grade AV reliability.",
      "Provide smooth badge pickup, sponsor visibility, and curated hospitality.",
      "Protect budget integrity across venue, AV production, speakers, and catering.",
    ],
    budgetWeights: {
      Venue: 0.25,
      "Food and refreshments": 0.25,
      Decoration: 0.07,
      "Equipment and technology": 0.18,
      "Marketing and promotion": 0.09,
      Transportation: 0.05,
      Entertainment: 0.03,
      Miscellaneous: 0.02,
      "Emergency reserve": 0.06,
    },
    defaultDurationHours: 8,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 60,
        activity: "Production Call, Stage AV Check & Speaker Tech Rehearsal",
        description: "Test confidence monitors, slide clickers, livestream feed, and lapel mics.",
        team: "AV Production & Stage Manager",
        resources: ["Confidence Monitor", "Lapel Mics", "Slide Clicker", "Backup Laptop"],
      },
      {
        offsetMins: 60,
        durationMins: 45,
        activity: "Delegate Badge Pickup & Morning Networking Tea",
        description: "QR badge printing, speaker green-room check-in, and breakfast tea.",
        team: "Registration & Hospitality",
        resources: ["Badge Printers", "Lanyards", "Coffee/Tea Stations"],
      },
      {
        offsetMins: 105,
        durationMins: 60,
        activity: "Opening Keynote & Industry State Address",
        description: "Welcome remarks and flagship keynote presentation.",
        team: "Conference Chair & AV",
        resources: ["Main Stage LED", "Lectern Mic"],
      },
      {
        offsetMins: 180,
        durationMins: 90,
        activity: "Panel Discussion & Breakout Track Sessions",
        description: "Moderated expert panel with live audience Q&A.",
        team: "Track Moderators & Floor Mics",
        resources: ["Panel Chairs", "2 Floor Mics", "Timer Display"],
      },
      {
        offsetMins: 270,
        durationMins: 60,
        activity: "Executive Networking Lunch",
        description: "Multi-station buffet lunch and sponsor expo walkthrough.",
        team: "Catering & Expo Team",
        resources: ["Buffet Counters", "Expo Booths", "Reserved Speaker Tables"],
      },
      {
        offsetMins: 330,
        durationMins: 90,
        activity: "Afternoon Lightning Talks & Fireside Chat",
        description: "Curated case studies and interactive closing fireside.",
        team: "Program Committee",
        resources: ["Stage Mic", "Q&A Moderation App"],
      },
      {
        offsetMins: 420,
        durationMins: 45,
        activity: "Closing Remarks, High Tea & Venue Strike",
        description: "Summarize takeaways, thank partners, and collect rented AV gear.",
        team: "Core Ops Team",
        resources: ["High Tea Counter", "AV Inventory Checklist"],
      },
    ],
    resources: [
      "Dual projection/LED setup with hot-swap backup presentation laptop",
      "Badge printing/QR check-in terminals and speaker green room",
      "Lapel mics, 2 aisle Q&A mics, and stage countdown timer",
      "Printed directional signage and emergency exit marshals",
    ],
  },
  Seminar: {
    defaultTitle: "Focused Academic & Professional Seminar",
    objectives: [
      "Facilitate clear speaker delivery and high audience engagement during Q&A.",
      "Keep hall booking, AV clarity, and refreshment breaks running on schedule.",
      "Maintain disciplined INR allocation with a built-in contingency buffer.",
    ],
    budgetWeights: {
      Venue: 0.25,
      "Food and refreshments": 0.26,
      Decoration: 0.06,
      "Equipment and technology": 0.17,
      "Marketing and promotion": 0.1,
      Transportation: 0.05,
      Entertainment: 0.0,
      Miscellaneous: 0.04,
      "Emergency reserve": 0.07,
    },
    defaultDurationHours: 4,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 35,
        activity: "Hall Setup & Audio-Visual Calibration",
        description: "Verify podium mic, slide deck aspect ratio, and hall acoustics.",
        team: "AV Coordinator",
        resources: ["Podium Mic", "Projector", "Backup Clicker"],
      },
      {
        offsetMins: 35,
        durationMins: 25,
        activity: "Attendee Registration & Welcome Tea",
        description: "Check in guests, distribute seminar folders, and seat VIPs.",
        team: "Registration Desk",
        resources: ["Attendance Sheet", "Seminar Folders", "Tea Counter"],
      },
      {
        offsetMins: 60,
        durationMins: 75,
        activity: "Keynote Lecture & Case Study Presentation",
        description: "Primary seminar address followed by structured key takeaways.",
        team: "Guest Speaker & Host",
        resources: ["Slide Deck", "Laser Pointer", "Water Pitcher"],
      },
      {
        offsetMins: 135,
        durationMins: 30,
        activity: "Refreshment Break & Speaker Meet-and-Greet",
        description: "Snacks, tea/coffee, and informal networking.",
        team: "Hospitality Team",
        resources: ["Snack Boxes / High Tea", "Napkins"],
      },
      {
        offsetMins: 165,
        durationMins: 45,
        activity: "Moderated Audience Q&A & Discussion",
        description: "Open floor questions managed by two volunteer mic runners.",
        team: "Moderator & Volunteers",
        resources: ["2 Handheld Mics", "Question Cards"],
      },
      {
        offsetMins: 210,
        durationMins: 25,
        activity: "Vote of Thanks, Memento Handover & Wrap-Up",
        description: "Present speaker memento, capture group photo, and clear hall.",
        team: "Organizing Lead",
        resources: ["Speaker Memento", "Group Photo Backdrop"],
      },
    ],
    resources: [
      "Seminar hall PA system, podium mic, and 2 audience Q&A mics",
      "Speaker hospitality kit, water, and appreciation memento",
      "Registration desk with attendee list and directional posters",
    ],
  },
  Wedding: {
    defaultTitle: "Wedding Celebration & Reception",
    objectives: [
      "Orchestrate rituals, family hospitality, photography, and dining without delays.",
      "Ensure comfortable seating, lighting, and seamless vendor coordination.",
      "Protect the family budget with explicit vendor payment milestones and reserve funds.",
    ],
    budgetWeights: {
      Venue: 0.24,
      "Food and refreshments": 0.34,
      Decoration: 0.16,
      "Equipment and technology": 0.06,
      "Marketing and promotion": 0.02,
      Transportation: 0.05,
      Entertainment: 0.05,
      Miscellaneous: 0.02,
      "Emergency reserve": 0.06,
    },
    defaultDurationHours: 7,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 60,
        activity: "Mandap/Stage Decor Check & Vendor Briefing",
        description: "Verify floral freshness, lighting cues, generator backup, and seating plan.",
        team: "Wedding Coordinator & Decor",
        resources: ["Floral Stage", "Generator Backup", "Seating Chart"],
      },
      {
        offsetMins: 60,
        durationMins: 60,
        activity: "Guest Arrival, Welcome Drinks & Baraat / Procession",
        description: "Receive guests with welcome garlands, refreshments, and music.",
        team: "Family Hospitality & Music",
        resources: ["Welcome Counter", "Dhol/Sound Setup", "Valet Team"],
      },
      {
        offsetMins: 120,
        durationMins: 90,
        activity: "Main Wedding Ceremony / Vows & Rituals",
        description: "Conduct core ceremony with priest/officiant mic and photography coverage.",
        team: "Ceremony Coordinator & Photo Team",
        resources: ["Ceremony Essentials", "Cordless Mic", "Stage Lighting"],
      },
      {
        offsetMins: 210,
        durationMins: 45,
        activity: "Couple Portraits & Family Stage Photos",
        description: "Organized family photo groups while starters circulate.",
        team: "Photography Crew & Coordinator",
        resources: ["Photo Shot List", "Starter Trays"],
      },
      {
        offsetMins: 255,
        durationMins: 90,
        activity: "Grand Wedding Feast & Live Music",
        description: "Open multi-cuisine dinner buffet with elder seating assistance.",
        team: "Catering Manager & Floor Staff",
        resources: ["Buffet Counters", "VIP Dining Area", "Handwash Stations"],
      },
      {
        offsetMins: 345,
        durationMins: 45,
        activity: "Dessert Service, Gift Collection & Guest Send-Off",
        description: "Secure gift envelopes, distribute sweet boxes, and coordinate transport.",
        team: "Family Elders & Transport Lead",
        resources: ["Gift Ledger Box", "Sweet Boxes", "Cab/Shuttle List"],
      },
    ],
    resources: [
      "Silent DG power backup for lighting, mandap, and catering",
      "Dedicated bridal/groom green rooms and elder-accessible seating",
      "Valet/shuttle coordination and secure gift registry desk",
    ],
  },
  "Custom Event": {
    defaultTitle: "Custom Curated Event",
    objectives: [
      "Tailor timeline, vendor allocations, and guest logistics to custom event instructions.",
      "Eliminate schedule overlaps and unbudgeted hidden vendor costs.",
      "Deliver clear pre-event accountability through a phased preparation checklist.",
    ],
    budgetWeights: {
      Venue: 0.22,
      "Food and refreshments": 0.28,
      Decoration: 0.1,
      "Equipment and technology": 0.14,
      "Marketing and promotion": 0.07,
      Transportation: 0.05,
      Entertainment: 0.05,
      Miscellaneous: 0.03,
      "Emergency reserve": 0.06,
    },
    defaultDurationHours: 6,
    scheduleBlocks: [
      {
        offsetMins: 0,
        durationMins: 45,
        activity: "Venue Readiness, Safety Walk & AV Check",
        description: "Inspect seating layout, electrical loads, microphones, and signage.",
        team: "Operations & Tech Lead",
        resources: ["PA/Mic Kit", "Floor Plan", "Signage"],
      },
      {
        offsetMins: 45,
        durationMins: 35,
        activity: "Guest Check-In & Welcome Refreshments",
        description: "Smooth entry screening, badge/pass verification, and welcome drinks.",
        team: "Hospitality & Check-In",
        resources: ["Check-In Desk", "Welcome Drinks"],
      },
      {
        offsetMins: 80,
        durationMins: 90,
        activity: "Core Program Block 1",
        description: "Opening showcase, main presentation, or primary activity session.",
        team: "Program Lead",
        resources: ["Main Stage / Activity Zone", "Timer"],
      },
      {
        offsetMins: 170,
        durationMins: 50,
        activity: "Meal / Refreshment Service & Networking",
        description: "Structured dining break aligned with specified dietary preferences.",
        team: "Catering Coordinator",
        resources: ["Food Counters", "Water Stations", "Waste Bins"],
      },
      {
        offsetMins: 220,
        durationMins: 80,
        activity: "Core Program Block 2 & Interactive Session",
        description: "Feature showcase, collaborative session, or entertainment highlight.",
        team: "Program & Stage Team",
        resources: ["AV System", "Activity Materials"],
      },
      {
        offsetMins: 300,
        durationMins: 40,
        activity: "Closing Remarks, Feedback & Teardown",
        description: "Wrap up, collect feedback, settle vendor bills, and clear venue.",
        team: "Core Organizing Team",
        resources: ["Feedback QR", "Vendor Sign-Off Sheet"],
      },
    ],
    resources: [
      "Audio-visual setup with backup cables and power strips",
      "Guest check-in station, signage, and drinking water stations",
      "First-aid kit and emergency vendor contact sheet",
    ],
  },
};

function minsToTime(totalMins: number): string {
  const clamped = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function buildScaledSchedule(
  tpl: EventTemplate,
  requestedHours: number | undefined,
  withCycle1Overlap: boolean
): ScheduleItem[] {
  const startMinute = 9 * 60; // 09:00 start
  const lastBlock = tpl.scheduleBlocks[tpl.scheduleBlocks.length - 1];
  const baseTotalMins = lastBlock
    ? lastBlock.offsetMins + lastBlock.durationMins
    : tpl.defaultDurationHours * 60;
  const targetTotalMins = requestedHours
    ? Math.max(60, Math.min(20 * 60, Math.round(requestedHours * 60)))
    : baseTotalMins;
  const scale = baseTotalMins > 0 ? targetTotalMins / baseTotalMins : 1;

  let cursor = 0;
  return tpl.scheduleBlocks.map((block, idx) => {
    const scaledDur = Math.max(10, Math.round((block.durationMins * scale) / 5) * 5);
    const prevEnd =
      idx > 0
        ? tpl.scheduleBlocks[idx - 1].offsetMins +
          tpl.scheduleBlocks[idx - 1].durationMins
        : 0;
    const rawGap = idx > 0 ? block.offsetMins - prevEnd : 0;
    const scaledGap = Math.max(0, Math.round((rawGap * scale) / 5) * 5);
    const blockStart = cursor + scaledGap;
    const overlapShift = withCycle1Overlap && idx === 1 ? -15 : 0;
    const s = startMinute + Math.max(0, blockStart + overlapShift);
    const e = startMinute + blockStart + scaledDur;
    cursor = blockStart + scaledDur;

    return {
      id: `sch-${idx + 1}`,
      startTime: minsToTime(s),
      endTime: minsToTime(e),
      activity: block.activity,
      description: block.description,
      responsibleTeam: block.team,
      requiredResources: block.resources,
    };
  });
}

export function generateDemoMastermind(
  input: EventInput,
  promptConfig?: RuntimeAgentPromptConfig
): MastermindOutput {
  const tpl = EVENT_TEMPLATES[input.eventType];
  const mmSimple = promptConfig?.simpleConfig as
    | MastermindSimpleConfig
    | undefined;
  const eventTitle =
    input.eventName?.trim() ||
    (input.location?.trim()
      ? `${tpl.defaultTitle} — ${input.location.trim()}`
      : tpl.defaultTitle);
  const daysLeft = getDaysUntilEvent(input.eventDate);

  const clampDays = (idealDays: number) =>
    Math.min(daysLeft, Math.max(0, idealDays));

  const tasks: MastermindTask[] = [
    {
      id: "task-1",
      title: "Lock event scope, guest capacity & budget ceiling",
      description: `Confirm ${input.guestCount} guest capacity, ${input.durationHours || tpl.defaultDurationHours}-hour format, and hard INR spending cap of ${formatINR(input.totalBudgetInr)}.`,
      stage: "1. Strategy & Venue Lock",
      priority: "Critical",
      dependencies: [],
      daysBeforeEvent: clampDays(28),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(28)),
      ownerRole: "Event Director",
    },
    {
      id: "task-2",
      title: "Finalize venue booking & floor plan",
      description: input.venueInfo?.trim()
        ? `Confirm layout, power load, and access hours for ${input.venueInfo.trim()}.`
        : `Shortlist and book a venue sized comfortably for ${input.guestCount} guests with backup power.`,
      stage: "1. Strategy & Venue Lock",
      priority: "Critical",
      dependencies: ["task-1"],
      daysBeforeEvent: clampDays(21),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(21)),
      ownerRole: "Venue Coordinator",
    },
    {
      id: "task-3",
      title: "Confirm catering vendor & dietary menu",
      description: `Finalize per-plate pricing for ${input.guestCount} guests (${input.foodPreferences?.trim() || "Balanced Veg / Standard menu"}).`,
      stage: "2. Vendors & Procurement",
      priority: "Critical",
      dependencies: ["task-2"],
      daysBeforeEvent: clampDays(14),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(14)),
      ownerRole: "Hospitality Lead",
    },
    {
      id: "task-4",
      title: "Book AV, sound, lighting & tech equipment",
      description: "Lock microphones, projection, Wi-Fi/hotspot redundancy, and stage sound vendor.",
      stage: "2. Vendors & Procurement",
      priority: "High",
      dependencies: ["task-2"],
      daysBeforeEvent: clampDays(12),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(12)),
      ownerRole: "Technical Lead",
    },
    {
      id: "task-5",
      title: "Launch invitations, registration & comms",
      description: `Open guest RSVP/ticketing for ${input.guestCount} attendees with clear timings and venue directions.`,
      stage: "3. Guest Experience & Comms",
      priority: "High",
      dependencies: ["task-2"],
      daysBeforeEvent: clampDays(10),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(10)),
      ownerRole: "Communications Lead",
    },
    {
      id: "task-6",
      title: "Arrange decor, signage & print collateral",
      description: "Order backdrop banners, registration standees, direction boards, and badges.",
      stage: "3. Guest Experience & Comms",
      priority: "Medium",
      dependencies: ["task-2", "task-5"],
      daysBeforeEvent: clampDays(7),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(7)),
      ownerRole: "Design & Decor Lead",
    },
    {
      id: "task-7",
      title: "Prepare safety, first-aid & volunteer roster",
      description: "Assign check-in, stage, crowd marshal, and emergency contact roles.",
      stage: "4. Operations & Rehearsal",
      priority: "High",
      dependencies: ["task-3", "task-4"],
      daysBeforeEvent: clampDays(3),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(3)),
      ownerRole: "Operations Manager",
    },
    {
      id: "task-8",
      title: "Execute venue walkthrough & AV dry run",
      description: "Test all microphones, slides, generator switchover, and catering setup layout.",
      stage: "4. Operations & Rehearsal",
      priority: "Critical",
      dependencies: ["task-4", "task-6", "task-7"],
      daysBeforeEvent: clampDays(1),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(1)),
      ownerRole: "Technical & Ops Lead",
    },
    {
      id: "task-9",
      title: "Run live event schedule & post-event settlement",
      description: "Manage live transitions, settle vendor balances against receipts, and complete feedback/cleanup.",
      stage: "5. Execution & Wrap-Up",
      priority: "Critical",
      dependencies: ["task-8"],
      daysBeforeEvent: 0,
      suggestedDeadline: input.eventDate,
      ownerRole: "Event Director",
    },
  ];

  let finalTasks = [...tasks];
  if (mmSimple?.planningStyle === "Fast") {
    finalTasks = finalTasks.filter(
      (t) => t.id !== "task-6" && t.id !== "task-7"
    );
    finalTasks = finalTasks.map((t) =>
      t.id === "task-8" ? { ...t, dependencies: ["task-4"] } : t
    );
  } else if (
    mmSimple?.planningStyle === "Detailed" ||
    mmSimple?.taskDetail === "Detailed"
  ) {
    finalTasks.push({
      id: "task-10",
      title: "Confirm backup vendor contacts & contingency escalation matrix",
      description:
        "Document alternate AV, power, and catering standby contacts before event week.",
      stage: "4. Operations & Rehearsal",
      priority:
        mmSimple?.priorityApproach === "Deadline-focused" ? "Critical" : "High",
      dependencies: ["task-3", "task-4"],
      daysBeforeEvent: clampDays(2),
      suggestedDeadline: addDaysToIsoDate(input.eventDate, -clampDays(2)),
      ownerRole: "Operations Manager",
    });
  }

  if (mmSimple?.priorityApproach === "Deadline-focused") {
    finalTasks = finalTasks.map((t) =>
      t.id === "task-4" || t.id === "task-5"
        ? { ...t, priority: "Critical" }
        : t
    );
  }

  const assumptionAnalysis = analyzeEventAssumptions(input);
  const effectiveDuration = input.durationHours ?? tpl.defaultDurationHours;

  const assumptions = [
    `INR cost baselines are unconfirmed planning estimates for ${input.location?.trim() || "an Indian metro/tier-1 city (location unspecified)"}.`,
    input.venueInfo?.trim()
      ? `Venue baseline: ${input.venueInfo.trim()} (availability & contract unconfirmed).`
      : "Venue type is unconfirmed; standard indoor/semi-covered venue capacity assumed.",
    `Target attendance: ${input.guestCount} guests over ${effectiveDuration} hour(s)${input.durationHours ? " (organizer-specified)" : " (default template duration)"}.`,
    ...assumptionAnalysis.warnings.map((w) => `${w.title}: ${w.message}`),
    ...(input.specialRequirements?.trim()
      ? [`Special requirement incorporated: "${input.specialRequirements.trim()}".`]
      : []),
    ...(promptConfig
      ? [
          `Prompt Studio config applied (v${promptConfig.versionNumber}${
            promptConfig.templateId ? `, template: ${promptConfig.templateId}` : ""
          }): ${mmSimple?.planningStyle ?? "Balanced"} style, ${mmSimple?.priorityApproach ?? "Balanced"} priorities.${
            promptConfig.customInstructions.trim()
              ? ` Custom note: "${promptConfig.customInstructions.trim()}"`
              : ""
          }`,
        ]
      : []),
    assumptionAnalysis.bookingDisclaimer,
  ];

  const orderedTasks = enforceMonotonicTaskDeadlines(
    finalTasks,
    input.eventDate
  );

  return {
    eventTitle,
    eventObjectives: tpl.objectives,
    preparationStages: [
      {
        name: "1. Strategy & Venue Lock",
        objective: "Confirm guest capacity, budget limits, and primary venue contract.",
        timeframe: `${clampDays(28)}–${clampDays(21)} days before event`,
      },
      {
        name: "2. Vendors & Procurement",
        objective: "Lock catering, AV/technical gear, and transport logistics.",
        timeframe: `${clampDays(14)}–${clampDays(10)} days before event`,
      },
      {
        name: "3. Guest Experience & Comms",
        objective: "Run RSVPs, print signage, and finalize decor elements.",
        timeframe: `${clampDays(10)}–${clampDays(5)} days before event`,
      },
      {
        name: "4. Operations & Rehearsal",
        objective: "Brief volunteers, verify safety kits, and perform AV dry run.",
        timeframe: `${clampDays(3)}–1 day before event`,
      },
      {
        name: "5. Execution & Wrap-Up",
        objective: "Deliver schedule cleanly and reconcile vendor expenses.",
        timeframe: "Event day & +2 days",
      },
    ],
    tasks: orderedTasks,
    planningAssumptions: assumptions,
  };
}

/**
 * Generates Workhorse's Cycle 1 draft. Deliberately includes realistic planning pitfalls
 * (e.g., an initial 15-minute overlap on setup/check-in and omitted emergency reserve / first-aid task)
 * so Devil's Advocate performs genuine risk detection and triggers Workhorse's Cycle 2 correction.
 */
export function generateDemoWorkhorseCycle1(
  input: EventInput,
  mastermind: MastermindOutput,
  promptConfig?: RuntimeAgentPromptConfig
): WorkhorseOutput {
  const tpl = EVENT_TEMPLATES[input.eventType];
  // Deliberate realistic Cycle 1 mistake: block 1 starts 15 mins early while block 0 is still finishing!
  const schedule = buildScaledSchedule(tpl, input.durationHours, true);
  const whSimple = promptConfig?.simpleConfig as
    | WorkhorseSimpleConfig
    | undefined;

  // Deliberate realistic Cycle 1 budget oversight:
  // Emergency reserve set to 0% initially (pushed into Decoration/Miscellaneous) so Devil's Advocate flags missing reserve!
  const draftWeights: Record<string, number> = { ...tpl.budgetWeights };
  const movedReserve = draftWeights["Emergency reserve"] || 0.06;
  draftWeights["Emergency reserve"] = 0;
  draftWeights["Decoration"] = (draftWeights["Decoration"] || 0.1) + movedReserve * 0.6;
  draftWeights["Miscellaneous"] = (draftWeights["Miscellaneous"] || 0.04) + movedReserve * 0.4;

  const total = input.totalBudgetInr;
  const categories = Object.entries(draftWeights);
  let running = 0;

  const budget: BudgetCategoryInput[] = categories.map(([cat, weight], idx) => {
    const isLast = idx === categories.length - 1;
    const allocated = isLast ? Math.max(0, total - running) : Math.round(total * weight);
    running += allocated;
    const estimated = Math.round(allocated * 0.94);
    return {
      id: `budget-${idx + 1}`,
      category: cat,
      allocatedAmount: allocated,
      estimatedExpense: estimated,
      notes:
        cat === "Food and refreshments"
          ? `Estimated for ${input.guestCount} guests (${input.foodPreferences?.trim() || "Standard menu"})`
          : cat === "Emergency reserve"
          ? "Draft omitted contingency buffer"
          : `Initial allocation for ${cat.toLowerCase()}`,
    };
  });

  const checklist: ChecklistItem[] = [
    {
      id: "chk-1",
      group: "Before the event",
      title: "Confirm venue contract & floor capacity",
      description: `Sign venue terms for ${input.guestCount} guests and confirm power load.`,
      priority: "Critical",
      deadline: addDaysToIsoDate(input.eventDate, -Math.min(getDaysUntilEvent(input.eventDate), 14)),
      completed: false,
      sourceTaskId: "task-2",
    },
    {
      id: "chk-2",
      group: "Before the event",
      title: "Lock catering menu & advance deposit",
      description: `Confirm final plate count and dietary split (${input.foodPreferences?.trim() || "Veg/Mixed"}).`,
      priority: "Critical",
      deadline: addDaysToIsoDate(input.eventDate, -Math.min(getDaysUntilEvent(input.eventDate), 10)),
      completed: false,
      sourceTaskId: "task-3",
    },
    {
      id: "chk-3",
      group: "One week before",
      title: "Send final reminder & venue map to guests",
      description: "Share parking info, entry timings, and contact helpline.",
      priority: "High",
      deadline: addDaysToIsoDate(input.eventDate, -Math.min(getDaysUntilEvent(input.eventDate), 7)),
      completed: false,
      sourceTaskId: "task-5",
    },
    {
      id: "chk-4",
      group: "One week before",
      title: "Finalize vendor run-of-show & delivery slots",
      description: "Share loading bay times with decor, catering, and tech vendors.",
      priority: "High",
      deadline: addDaysToIsoDate(input.eventDate, -Math.min(getDaysUntilEvent(input.eventDate), 5)),
      completed: false,
      sourceTaskId: "task-4",
    },
    {
      id: "chk-5",
      group: "One day before",
      title: "Print signage, badges & attendee roster",
      description: "Pack registration kit, QR sheets, and spare stationery.",
      priority: "Medium",
      deadline: addDaysToIsoDate(input.eventDate, -Math.min(getDaysUntilEvent(input.eventDate), 1)),
      completed: false,
      sourceTaskId: "task-6",
    },
    {
      id: "chk-6",
      group: "Event day",
      title: "Open registration & welcome hospitality desk",
      description: "Set up check-in tablets, wristbands/badges, and water stations.",
      priority: "Critical",
      deadline: input.eventDate,
      completed: false,
      sourceTaskId: "task-9",
    },
    {
      id: "chk-7",
      group: "After the event",
      title: "Reconcile vendor invoices & send thank-you notes",
      description: "Match receipts to estimated spend and release final balances.",
      priority: "Medium",
      deadline: addDaysToIsoDate(input.eventDate, 2),
      completed: false,
      sourceTaskId: "task-9",
    },
  ];

  // Note: intentionally omit AV rehearsal / first aid checklist on Cycle 1 for large/tech events
  // when appropriate so Devil's Advocate flags and Workhorse corrects them in Cycle 2.

  return {
    eventName: mastermind.eventTitle,
    schedule,
    budget,
    checklist,
    resourceRequirements: tpl.resources,
    executionNotes: [
      `Draft 1 generated for ${input.guestCount} guests with total budget ${formatINR(input.totalBudgetInr)}.`,
      ...(promptConfig
        ? [
            `Workhorse Prompt v${promptConfig.versionNumber} (${whSimple?.budgetApproach ?? "Balanced"} budget, ${whSimple?.scheduleDetail ?? "Detailed"} schedule)${
              promptConfig.customInstructions.trim()
                ? `: ${promptConfig.customInstructions.trim()}`
                : ""
            }`,
          ]
        : []),
      ...(input.specialRequirements?.trim()
        ? [`Special requirements noted: ${input.specialRequirements.trim()}`]
        : []),
    ],
  };
}

export function runDemoDevilsAdvocate(
  input: EventInput,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  cycle: number,
  promptConfig?: RuntimeAgentPromptConfig
): DevilsAdvocateOutput {
  const daSimple = promptConfig?.simpleConfig as
    | DevilsAdvocateSimpleConfig
    | undefined;
  const conflicts = detectScheduleConflicts(workhorse.schedule);
  const { summary: budgetSummary } = normalizeAndCalculateBudget(
    workhorse.budget,
    input.totalBudgetInr,
    input.guestCount
  );

  const deterministicIssues = runDeterministicAudit(
    input,
    mastermind,
    workhorse,
    budgetSummary,
    conflicts
  );

  const issues: ReviewIssue[] = [...deterministicIssues];

  if (daSimple?.reviewStrictness === "Very Strict") {
    const minStrictReserve = Math.round(input.totalBudgetInr * 0.08);
    if (
      budgetSummary.emergencyReserveAllocated > 0 &&
      budgetSummary.emergencyReserveAllocated < minStrictReserve
    ) {
      issues.push({
        id: "da-very-strict-reserve",
        title: "Very Strict Audit: Emergency Reserve Below 8% Target",
        severity: "Medium",
        category: "Budget",
        explanation: `Very Strict prompt policy recommends an 8% reserve (${formatINR(minStrictReserve)}); current reserve is ${formatINR(budgetSummary.emergencyReserveAllocated)}.`,
        suggestedSolution: `Consider shifting 2% from Decoration or Miscellaneous into Emergency reserve.`,
        affectedTasks: ["budget-emergency"],
        status: "Open",
      });
    }
  }

  // Check if special requirements were addressed in notes/checklist
  if (input.specialRequirements?.trim()) {
    const reqLower = input.specialRequirements.trim().toLowerCase();
    const allText = [
      ...workhorse.checklist.map((c) => `${c.title} ${c.description}`),
      ...workhorse.executionNotes,
      ...workhorse.resourceRequirements,
    ]
      .join(" ")
      .toLowerCase();
    const keywords = reqLower.split(/\s+/).filter((w) => w.length > 4);
    const covered =
      keywords.length === 0 || keywords.some((kw) => allText.includes(kw));
    if (!covered) {
      issues.push({
        id: "da-special-req",
        title: "Special Requirement Needs Explicit Checklist Coverage",
        severity: "High",
        category: "Checklist",
        explanation: `User specified "${input.specialRequirements.trim()}", which is not yet tied to a dedicated preparation checklist owner.`,
        suggestedSolution:
          "Add a dedicated checklist action item addressing the special requirement prior to event day.",
        affectedTasks: ["checklist-special-req"],
        status: "Open",
      });
    }
  }

  const hasCriticalOrHigh = issues.some(
    (i) => i.severity === "Critical" || i.severity === "High"
  );

  const tasksToRegenerate = Array.from(
    new Set(issues.flatMap((i) => i.affectedTasks))
  );

  if (hasCriticalOrHigh) {
    return {
      approvalStatus: "Needs Correction",
      summary: `Cycle ${cycle} audit flagged ${issues.length} issue(s) requiring Workhorse remediation before approval.`,
      issuesFound: issues,
      tasksToRegenerate,
      strengths: [
        "Logical stage progression from Mastermind dependencies.",
        "Clear team ownership assigned across event-day timeline blocks.",
      ],
    };
  }

  return {
    approvalStatus: "Approved",
    summary: `Cycle ${cycle} independent audit passed: zero schedule overlaps, INR budget balanced with emergency reserve, and safety/AV checks verified.`,
    issuesFound: issues,
    tasksToRegenerate: [],
    strengths: [
      "Chronological schedule verified conflict-free with transition buffers.",
      `All 9 budget categories sum cleanly within ${formatINR(input.totalBudgetInr)} including contingency reserve.`,
      "Preparation checklist covers pre-event, dry run, safety, and post-event settlement.",
    ],
  };
}

export function reviseDemoWorkhorse(
  input: EventInput,
  mastermind: MastermindOutput,
  previous: WorkhorseOutput,
  feedback: DevilsAdvocateOutput,
  promptConfig?: RuntimeAgentPromptConfig
): WorkhorseOutput {
  const tpl = EVENT_TEMPLATES[input.eventType];
  const whSimple = promptConfig?.simpleConfig as
    | WorkhorseSimpleConfig
    | undefined;
  // 1. Fix schedule overlaps & ensure clean transition buffers
  const fixedSchedule = buildScaledSchedule(tpl, input.durationHours, false);

  // 2. Rebalance budget to restore Emergency Reserve (>= 6%, or 8% for Cost-conscious)
  const weights: Record<string, number> = { ...tpl.budgetWeights };
  if (whSimple?.budgetApproach === "Cost-conscious") {
    weights["Emergency reserve"] = Math.max(weights["Emergency reserve"] || 0.06, 0.08);
    weights["Decoration"] = Math.max(0.04, (weights["Decoration"] || 0.1) - 0.02);
  } else if (whSimple?.budgetApproach === "Quality-focused") {
    weights["Food and refreshments"] = (weights["Food and refreshments"] || 0.25) + 0.03;
    weights["Miscellaneous"] = Math.max(0.01, (weights["Miscellaneous"] || 0.04) - 0.03);
  }
  const foodSkipped =
    input.foodPreferences?.toLowerCase().includes("no food") ||
    input.foodPreferences?.toLowerCase().includes("none");

  if (foodSkipped) {
    const freed = weights["Food and refreshments"] || 0.25;
    weights["Food and refreshments"] = 0;
    weights["Equipment and technology"] += freed * 0.4;
    weights["Venue"] += freed * 0.4;
    weights["Emergency reserve"] += freed * 0.2;
  } else {
    // Ensure food gets adequate share when per-guest budget is tight
    const currentFoodPerGuest =
      (input.totalBudgetInr * (weights["Food and refreshments"] || 0.25)) /
      Math.max(1, input.guestCount);
    if (currentFoodPerGuest < 180 && input.totalBudgetInr / input.guestCount >= 320) {
      weights["Food and refreshments"] = Math.min(
        0.48,
        (190 * input.guestCount) / input.totalBudgetInr
      );
      const remainingShare = 1 - weights["Food and refreshments"] - 0.06;
      const otherKeys = Object.keys(weights).filter(
        (k) => k !== "Food and refreshments" && k !== "Emergency reserve"
      );
      const otherSum = otherKeys.reduce((acc, k) => acc + weights[k], 0);
      for (const k of otherKeys) {
        weights[k] = otherSum > 0 ? (weights[k] / otherSum) * remainingShare : 0;
      }
      weights["Emergency reserve"] = 0.06;
    }
  }

  const total = input.totalBudgetInr;
  const entries = Object.entries(weights);
  let running = 0;
  const fixedBudget: BudgetCategoryInput[] = entries.map(([cat, w], idx) => {
    const isLast = idx === entries.length - 1;
    const allocated = isLast ? Math.max(0, total - running) : Math.round(total * w);
    running += allocated;
    const estimated = Math.round(allocated * 0.92);
    return {
      id: `budget-${idx + 1}`,
      category: cat,
      allocatedAmount: allocated,
      estimatedExpense: estimated,
      notes:
        cat === "Emergency reserve"
          ? "Earmarked 6%+ contingency reserve inside category allocations (not unallocated)"
          : cat === "Food and refreshments"
          ? `Projected ${formatINR(allocated / Math.max(1, input.guestCount))}/guest across ${input.guestCount} guests (${input.foodPreferences?.trim() || "Standard"})`
          : `Projected baseline allocation for ${cat.toLowerCase()} (unconfirmed quote)`,
    };
  });

  // 3. Add missing AV rehearsal, safety/first-aid, and special requirement checklist items
  const revisedChecklist: ChecklistItem[] = [...previous.checklist];
  const existingTitles = new Set(revisedChecklist.map((c) => c.title.toLowerCase()));

  const addIfMissing = (item: ChecklistItem) => {
    if (!existingTitles.has(item.title.toLowerCase())) {
      revisedChecklist.push(item);
      existingTitles.add(item.title.toLowerCase());
    }
  };

  addIfMissing({
    id: `chk-av-${revisedChecklist.length + 1}`,
    group: "One day before",
    title: "Conduct full AV, microphone & power backup dry run",
    description:
      "Test projector, wireless microphones, presentation clicker, and generator switchover.",
    priority: "Critical",
    deadline: addDaysToIsoDate(
      input.eventDate,
      -Math.min(getDaysUntilEvent(input.eventDate), 1)
    ),
    completed: false,
    sourceTaskId: "task-8",
  });

  addIfMissing({
    id: `chk-safety-${revisedChecklist.length + 2}`,
    group: "Event day",
    title: "Verify first-aid kit, emergency exits & crowd marshals",
    description: `Stage stocked first-aid box, confirm clear exits for ${input.guestCount} attendees, and brief volunteer marshals.`,
    priority: "High",
    deadline: input.eventDate,
    completed: false,
    sourceTaskId: "task-7",
  });

  if (input.specialRequirements?.trim()) {
    addIfMissing({
      id: `chk-special-${revisedChecklist.length + 3}`,
      group: "One day before",
      title: "Verify special requirement readiness",
      description: `Confirm fulfillment of: ${input.specialRequirements.trim()}`,
      priority: "High",
      deadline: addDaysToIsoDate(
        input.eventDate,
        -Math.min(getDaysUntilEvent(input.eventDate), 1)
      ),
      completed: false,
      sourceTaskId: "task-7",
    });
  }

  return {
    eventName: mastermind.eventTitle,
    schedule: fixedSchedule,
    budget: fixedBudget,
    checklist: revisedChecklist,
    resourceRequirements: [
      ...previous.resourceRequirements,
      "Stocked First-Aid Kit & Emergency Vendor Contact Sheet",
    ],
    executionNotes: [
      ...previous.executionNotes,
      `Revised after Devil's Advocate review: resolved ${feedback.issuesFound.length} flagged issue(s), removed schedule overlap, and restored emergency reserve.`,
    ],
  };
}
