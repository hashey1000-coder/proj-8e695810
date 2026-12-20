// Ad units for the avads (advergic) network. The network's script finds these
// containers by id, so each unit may appear at most once per page; the
// in-content repeater can appear as often as needed (it finds those by the
// "lazy" class and their parent-unit attribute).
//
// A slot is an empty div with no height and no margin until the network puts
// an ad in it, so visitors who decline cookies (and pages that don't fill)
// show no empty boxes. Slots we want filled are never display:none, because
// the network skips hidden containers and its lazy loading needs a real box.
//
// Coverage rule of thumb: on pages over ~3 screens, no stretch longer than
// ~2.5 screens without an ad, and no two ads within ~half a screen.

export type AdUnit = "Sidebar_Top" | "Sidebar_Bottom" | "Bottom_BTF" | "Leaderboard" | "In_Content";

const AD_ID_PREFIX = "Aewaittimes_Co_Uk_";

// m-0 also cancels space-y-* gaps from a parent while the slot is empty.
const SLOT_BASE = "m-0 w-full justify-center [&:has(*)]:my-6";
const SLOT_CLASS = `flex ${SLOT_BASE}`;
// Hidden below lg, so the network skips it there (no request made).
const SLOT_CLASS_DESKTOP = `hidden lg:flex ${SLOT_BASE}`;
// Hidden from lg up — for gap-fillers that only matter on long mobile pages.
const SLOT_CLASS_MOBILE = `flex lg:hidden ${SLOT_BASE}`;

export function AdSlot({
  unit,
  contained = false,
  desktopOnly = false,
}: {
  unit: AdUnit;
  /** Wrap in the site's max-width container (for slots between full-width sections). */
  contained?: boolean;
  /**
   * Only show on desktop. Use for slots that would land next to another ad
   * once the layout stacks on mobile — e.g. the bottom of a sidebar, which
   * drops below the content and sits right on top of the bottom banner.
   */
  desktopOnly?: boolean;
}) {
  const slot = (
    <div
      id={`${AD_ID_PREFIX}${unit}`}
      className={desktopOnly ? SLOT_CLASS_DESKTOP : SLOT_CLASS}
    />
  );
  return contained ? <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">{slot}</div> : slot;
}

/** Lazy in-content repeater. Safe to use any number of times on a page. */
export function AdRepeater({
  contained = false,
  mobileOnly = false,
}: {
  contained?: boolean;
  /**
   * Only show below lg. For gap-fillers on pages that are long on mobile but
   * compact on desktop, where the same ad would crowd its neighbours.
   */
  mobileOnly?: boolean;
}) {
  const slot = (
    <div
      className={`lazy ${mobileOnly ? SLOT_CLASS_MOBILE : SLOT_CLASS}`}
      parent-unit={`${AD_ID_PREFIX}In_Content`}
    />
  );
  return contained ? <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">{slot}</div> : slot;
}

/** Raw HTML for slots placed inside generated article HTML (guides). */
export const AD_IN_CONTENT_HTML = `<div id="${AD_ID_PREFIX}In_Content" class="${SLOT_CLASS}"></div>`;
export const AD_REPEATER_HTML = `<div class="lazy ${SLOT_CLASS}" parent-unit="${AD_ID_PREFIX}In_Content"></div>`;
