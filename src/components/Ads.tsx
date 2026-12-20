// Ad units for the avads (advergic) network. The network's script finds these
// containers by id, so each unit may appear at most once per page; the
// in-content repeater can appear as often as needed.
//
// A slot is an empty div with no height and no margin until the network puts
// an ad in it, so visitors who decline cookies (and pages that don't fill)
// show no empty boxes. Slots are never display:none, because the network's
// lazy loading needs a real on-page box to know when one scrolls into view.

export type AdUnit = "Sidebar_Top" | "Sidebar_Bottom" | "Bottom_BTF" | "Leaderboard" | "In_Content";

const AD_ID_PREFIX = "Aewaittimes_Co_Uk_";

// m-0 also cancels space-y-* gaps from a parent while the slot is empty.
const SLOT_CLASS = "m-0 w-full flex justify-center [&:has(*)]:my-6";

export function AdSlot({
  unit,
  contained = false,
}: {
  unit: AdUnit;
  /** Wrap in the site's max-width container (for slots between full-width sections). */
  contained?: boolean;
}) {
  const slot = <div id={`${AD_ID_PREFIX}${unit}`} className={SLOT_CLASS} />;
  return contained ? <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">{slot}</div> : slot;
}

/** Raw HTML for slots placed inside generated article HTML (guides). */
export const AD_IN_CONTENT_HTML = `<div id="${AD_ID_PREFIX}In_Content" class="${SLOT_CLASS}"></div>`;
export const AD_REPEATER_HTML = `<div class="lazy ${SLOT_CLASS}" parent-unit="${AD_ID_PREFIX}In_Content"></div>`;
