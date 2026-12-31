/**
 * Core domain model. Mirrors supabase/migrations/0001_init.sql so the mock
 * store can be swapped for Supabase without changing screens.
 */

export type Interest =
  | 'history'
  | 'outdoors'
  | 'museums'
  | 'culinary'
  | 'nightlife'
  | 'art'
  | 'shopping'
  | 'relaxation';

export type LatLng = { lat: number; lng: number };

export type LodgingPref = 'hotel' | 'rental' | 'hostel' | 'any';

/** Hotel loyalty programs we can prioritize. */
export type LoyaltyProgram = 'hyatt' | 'marriott' | 'hilton' | 'ihg' | 'accor';

export type User = {
  id: string;
  name: string;
  handle: string;
  /** A short public line about them, shown on their profile (at most 160 characters, plain text). */
  bio?: string;
  interests: Interest[];
  lodging: LodgingPref;
  loyalty: LoyaltyProgram[];
};

export type EventKind = 'festival' | 'music' | 'sports' | 'cultural';

/** A recurring event a trip is built around, e.g. Oktoberfest. */
export type TripEvent = {
  name: string;
  kind: EventKind;
  /** Human-readable timing, e.g. "Late September to early October". */
  when: string;
};

export type AnchorKind = 'wedding' | 'celebration' | 'concert' | 'sports' | 'conference' | 'other';

/**
 * The one thing a trip is planned around, at a set date, time and place
 * (a wedding, a concert, a conference). Its stops are locked: weather swaps,
 * suggestions and date changes plan around them instead of moving them.
 *
 * Private by default. Signed-out visitors of a published trip see only the
 * kind, date and rough area; the title, venue, notes and exact pin are kept
 * for members (see publicDoc() in src/lib/trip-ops.ts).
 */
export type TripAnchor = {
  id: string;
  kind: AnchorKind;
  title: string;
  /** YYYY-MM-DD, local to the event. */
  date: string;
  /** Local "HH:MM". */
  startTime?: string;
  endTime?: string;
  location: LatLng;
  venue?: string;
  /** Town or region, safe to show publicly, e.g. "Near Loznica, Serbia". */
  area?: string;
  notes?: string;
  /** Hide title, venue, notes and the exact pin from people outside the trip. Defaults to true. */
  private?: boolean;
  /**
   * Later: the shared event that every guest's own trip points at, so a
   * wedding's guests each plan their own days around the same event.
   */
  sharedEventId?: string;
};

export type MemberRole = 'owner' | 'editor' | 'viewer';

export type TripMember = { userId: string; role: MemberRole };

export type StopKind = 'place' | 'food' | 'excursion' | 'flight' | 'lodging' | 'transit';

export type BookingStatus = 'not_needed' | 'to_book' | 'booked';

/** A booking made inside or outside the app (link-out), tracked on the stop. */
export type Booking = {
  status: BookingStatus;
  /** Member responsible for booking this stop. */
  ownerId?: string;
  provider?: string;
  /** Deep link used for link-out booking. */
  url?: string;
  confirmationCode?: string;
  /** Price in minor units (cents) to avoid float drift. */
  priceCents?: number;
  currency?: string;
  paidById?: string;
};

/**
 * What something costs, as an estimate. Public on published trips, so it is
 * never what someone actually paid (that stays in Booking.priceCents, private).
 * Shared by stops (Stop.cost) and travel between stops (src/lib/travel.ts).
 */
export type CostEstimate = {
  /** Low end, in minor units (cents). */
  lowCents: number;
  /** High end, when it's a range. Unset or equal to lowCents for one number. */
  highCents?: number;
  /** ISO 4217 code, e.g. "EUR". */
  currency: string;
  /** For each traveler, or for the whole group (a taxi, a rental flat). */
  per: 'person' | 'group';
};

/** Who a trip suited, as the travelers say. Public on published trips. */
export type TripAudience = 'solo' | 'couples' | 'friends' | 'families' | 'budget';

/** Structured details of a flight the traveler typed in (see src/lib/flights.ts). */
export type FlightInfo = {
  /** 3-letter airport codes. */
  from: string;
  to: string;
  number?: string;
  /** Local landing time "HH:MM". The stop's startTime is the departure. */
  arriveTime?: string;
  /** True when it lands the day after the stop's day (overnight flights). */
  arrivesNextDay?: boolean;
};

/** The traveler's own verdict on a stop. Copied by nobody: a fork starts unrated. */
export type StopVerdict = 'must' | 'skippable';

/**
 * How the trip's travelers rated a stop: stars, whether it's a must do or can
 * go when time is short, and a short note. Public on published trips. Always
 * passed through cleanReview() in src/lib/review.ts, and the database cleans
 * it again on save (migration 0007).
 */
export type StopReview = {
  /** Whole stars, 1 to 5. */
  stars?: number;
  verdict?: StopVerdict;
  /** A blurb for people who fork the trip. Plain text, at most REVIEW_NOTE_MAX characters. Can stand alone, without stars. */
  note?: string;
  /**
   * On food stops: the travelers' photos of what they ordered, in order, at
   * most REVIEW_PHOTOS_MAX. Entries as in src/lib/photos.ts (shipped with the
   * site, or uploaded with location data removed). Travel with the review, so
   * a fork shows them in originReview, credited to whoever took them.
   */
  photos?: string[];
};

/** What a forked trip keeps from the trip it came from, credited to its traveler. */
export type TripOrigin = {
  /** The original traveler's display name when the trip was forked. */
  authorName: string;
  /** Their blurb about the whole trip. */
  blurb?: string;
};

/** What really happened at a stop, marked while traveling (src/lib/outcome.ts). */
export type OutcomeStatus = 'done' | 'skipped' | 'swapped';

/** What the travelers did instead of a swapped stop. */
export type SwappedFor = {
  /** Plain text, at most SWAP_TITLE_MAX characters. */
  title: string;
  kind?: StopKind;
  /** Where it was. Unset means about where the planned stop was. */
  location?: LatLng;
};

/** Did it, skipped it, or swapped it. One per stop for the whole group, like ratings. Public on published trips. */
export type StopOutcome = {
  status: OutcomeStatus;
  /** Only on 'swapped'. */
  instead?: SwappedFor;
};

/**
 * Credit for a piece (a stop or a day) taken from someone else's published
 * trip into your own (src/lib/pieces.ts). Public on published trips, so it
 * names only what was already public: the trip, its title and its traveler.
 */
export type PieceCredit = {
  /** The published trip the piece came from. */
  tripId: string;
  /** Its title when the piece was taken. */
  title: string;
  /** Its traveler's display name when the piece was taken. */
  authorName: string;
};

/** How a traveler gets from one stop to the next (src/lib/travel.ts). */
export type TravelMode = 'walk' | 'transit' | 'taxi' | 'drive';

export type Stop = {
  id: string;
  title: string;
  kind: StopKind;
  location: LatLng;
  /** Local time "HH:MM" */
  startTime?: string;
  notes?: string;
  tags: Interest[];
  booking: Booking;
  /** Members who opted out of this stop (personal itinerary variation). */
  skippedBy: string[];
  /** The place page this stop came from, if any. */
  placeId?: string;
  /**
   * The traveler's own photos from this stop, in order: paths on tripfork.app,
   * e.g. "/trips/croatia/split-kayaks.jpg". Always shown through photoSrc() in
   * src/lib/photos.ts. Not copied when forking.
   */
  photos?: string[];
  /** Set on the stops that are the trip's fixed event (trip.anchor.id). Locked in place. */
  anchorId?: string;
  /** Set on flights the traveler typed in themselves. */
  flight?: FlightInfo;
  /**
   * Travel to or from the traveler's home ("Leaving from" on the Plan tab).
   * Personal, so it's kept for members and left out of published trips and forks.
   */
  homeTravel?: boolean;
  /** The travelers' own rating and blurb. A fork keeps it as originReview, credited to them. */
  review?: StopReview;
  /** On a forked trip: the original traveler's rating and blurb. */
  originReview?: StopReview;
  /** What this stop costs, roughly. Public, and copied when forking. */
  cost?: CostEstimate;
  /** How long the stop takes, in minutes, as the travelers set it. Public, and copied when forking. */
  durationMin?: number;
  /**
   * What the travelers paid each, on a published trip whose author chose to
   * share it (Trip.sharePaid). Set only by publicDoc() from the private
   * booking price; never stored on the members' copy.
   */
  paid?: CostEstimate;
  /**
   * How the travelers get here from the stop before, when they picked it.
   * Unset means TripFork's guess from distance (src/lib/travel.ts).
   */
  travelTo?: { mode: TravelMode };
  /**
   * What really happened, marked on the Today view: did it, skipped it, or
   * swapped it for something else. Recaps and forks follow it. Not copied when forking.
   */
  outcome?: StopOutcome;
  /** Added by TripFork when a fork was made longer, not picked by any traveler. Shown with a "Suggested" label. */
  suggested?: boolean;
  /** Taken on its own from another traveler's trip, credited to them. `stopId` is the stop on their trip. */
  from?: PieceCredit & { stopId: string };
};

export type Day = {
  id: string;
  date: string;
  title?: string;
  stops: Stop[];
  /** The travelers' blurb about the day, for people who fork it. */
  blurb?: string;
  /** On a forked trip: the original traveler's blurb about the day. */
  originBlurb?: string;
  /** Taken as a whole day from another traveler's trip, credited to them. `dayId` is the day on their trip. */
  from?: PieceCredit & { dayId: string };
};

export type VoteOption = { id: string; label: string; voterIds: string[] };

export type Vote = {
  id: string;
  question: string;
  dayId?: string;
  createdById: string;
  options: VoteOption[];
  closed: boolean;
};

export type Expense = {
  id: string;
  description: string;
  amountCents: number;
  currency: string;
  paidById: string;
  /** Members sharing the cost; split evenly. */
  sharedByIds: string[];
  stopId?: string;
};

export type TripVisibility = 'private' | 'members' | 'public';

/** The author's choices for the recap shown at the top of a published trip. */
export type RecapSettings = {
  /** Stop photos to use, in order (site paths, as in Stop.photos). Unset means the trip's first photos. */
  photos?: string[];
  /** Which recap visitors see first. */
  style?: 'video' | 'story';
  /** Turn the recap off on the trip page. */
  hidden?: boolean;
};

export type Trip = {
  id: string;
  title: string;
  destination: string;
  /** Country name, matching src/lib/passport.ts. */
  country: string;
  coverEmoji: string;
  startDate: string;
  endDate: string;
  visibility: TripVisibility;
  /** Set when the trip was published after completion. */
  publishedAt?: string;
  /** When the trip last changed (ISO time). Kept off the public copy; drafts use it to sort. */
  editedAt?: string;
  /** Short name in the public link, tripfork.app/t/<slug>. Set on publish. */
  slug?: string;
  /** The trip this one was forked from, for attribution and fork counts. */
  forkedFromId?: string;
  event?: TripEvent;
  /** What this trip is built around, if anything. */
  anchor?: TripAnchor;
  /** The travelers' blurb about the whole trip, for people who fork it. */
  blurb?: string;
  /** On a forked trip: what it keeps from the original, credited. */
  origin?: TripOrigin;
  /**
   * Other travelers' trips this one took days or stops from, besides the one
   * it was forked from. Public when published, so the fork tree on their trip
   * can show it.
   */
  mixedFrom?: PieceCredit[];
  /**
   * On a fork, or a trip with pieces of others: a note to the original
   * traveler ("what I'd tell you"). Shows in their trip's fork tree only once
   * this trip is published. Plain text, at most FORK_NOTE_MAX characters.
   */
  forkNote?: string;
  /** Who the trip suited, picked by the travelers. Not copied when forking. */
  suitedFor?: TripAudience[];
  /** The author chose to show what each traveler paid on the public page. Off by default. */
  sharePaid?: boolean;
  /** How the recap looks on the trip's public page. Only the author changes it. */
  recap?: RecapSettings;
  /**
   * A group trip whose dates aren't picked yet: the month it's roughly in
   * ("2027-04"). Cleared once the group picks days.
   */
  roughMonth?: string;
  /**
   * When the organizer locked the plan: friends can still skip stops, book
   * and split costs, but stops change only through the organizer. Members only.
   */
  lockedAt?: string;
  authorId: string;
  members: TripMember[];
  days: Day[];
  votes: Vote[];
  expenses: Expense[];
};
